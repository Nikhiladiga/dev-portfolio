import { requirePublish, snapshot } from "../publication.js";
import { getImage, imageNames } from "./drafts.js";
import { findPull, openPull, prepareCommit, progress } from "./github.js";

function status(job, revision) {
  if (!job) return null;
  const { phase, message, pr } = job;
  return { phase, message, pr, current: job.revision === revision, published: Boolean(job.published) };
}

export async function publication(db, id, action, revision, live, connect) {
  const row = await db.prepare("SELECT * FROM drafts WHERE id = ?").bind(id).first();
  requirePublish(row, "Draft not found.", 404);
  let raw = await db.prepare("SELECT job FROM publications WHERE draft = ?").bind(id).first("job");
  let job = raw && JSON.parse(raw);
  const result = () => ({ live, job: status(job, row.revision) });

  // Claim this exact saved revision before any GitHub writes. A stale poll or second tab
  // cannot replace a newer publication, even if the draft is edited during a build.
  async function record(next, claim = false) {
    const text = JSON.stringify(next);
    const saved = await db
      .prepare(
        `INSERT INTO publications (draft, job)
      SELECT id, ? FROM drafts WHERE id = ? AND (? IS NULL OR revision = ?)
      ON CONFLICT(draft) DO UPDATE SET job = excluded.job WHERE publications.job = ?`,
      )
      .bind(text, id, claim ? revision : null, revision ?? null, raw ?? null)
      .run();
    requirePublish(saved.meta.changes === 1, "The draft or publication changed. Refresh its status.");
    raw = text;
    job = next;
  }

  if (action === "track") {
    if (live && job) {
      if (job.phase === "preparing" && Date.now() - job.started > 300000) {
        await record({
          ...job,
          phase: "retry",
          message: "The request timed out. Retry to resume publishing.",
        });
      } else if (job.pr && !["published", "closed", "preparing"].includes(job.phase)) {
        const update = await progress(await connect(), job);
        if (job.phase !== update.phase || job.message !== update.message) await record({ ...job, ...update });
      }
    }
    return result();
  }
  requirePublish(revision === row.revision, "The draft changed. Review the latest version.");
  if (action === "publish") {
    requirePublish(live, "GitHub publishing is disabled here.", 403);
    if (job && job.phase !== "retry" && job.phase !== "closed") {
      if (job.revision === revision) return result();
      requirePublish(job.phase === "published", "Finish or close the previous PR first.");
    }
  }
  const post = { ...JSON.parse(row.data), id, revision };
  const plan = snapshot(post, await imageNames(db, id), job?.published);
  if (action === "review") return { ...result(), plan };
  requirePublish(action === "publish", "Unknown action.", 404);

  // The PR may have been created even if the network dropped its response.
  // Never re-submit an earlier version when the writer has reviewed new edits.
  const interrupted = job?.phase === "retry" && job.head;
  const resume = interrupted && job.revision === revision;
  if (interrupted && !resume) {
    const previous = await findPull(await connect(), job);
    if (previous) {
      await record({
        ...job,
        pr: previous.number,
        phase: "attention",
        message: "Recovered the previous PR. Check its status before publishing newer edits.",
      });
      return result();
    }
  }
  const attempt = resume
    ? job
    : {
        id,
        revision,
        published: job?.published,
        branch: "studio/" + id + "-" + crypto.randomUUID(),
      };
  await record(
    { ...attempt, phase: "preparing", started: Date.now(), message: "Preparing the pull request…" },
    true,
  );
  try {
    const client = await connect();
    if (!job.head) {
      const commit = await prepareCommit(client, plan, job.published, async (name) => {
        const response = await getImage(db, id, name);
        requirePublish(response.ok, "An image is missing. Restore it and try again.");
        return new Uint8Array(await response.arrayBuffer());
      });
      await record({ ...job, ...commit });
    }
    const pull = await openPull(client, job);
    await record({ ...job, pr: pull.number });
    requirePublish(
      pull.head.sha === job.head && pull.base.ref === "master" && pull.state === "open",
      "The pull request no longer matches the reviewed version. Check it on GitHub.",
    );
    await record({ ...job, phase: "building", message: "Waiting for GitHub checks. Merge on GitHub when ready." });
  } catch (error) {
    const message = error.publishError ? error.message : "Publishing was interrupted. Your draft is safe.";
    await record({ ...job, phase: job.pr ? "attention" : "retry", message });
  }
  return result();
}
