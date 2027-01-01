import { importPKCS8, SignJWT } from "jose";
import { requirePublish } from "../publication.js";

const owner = "Nikhiladiga";
const repo = "dev-portfolio";
const base = "/repos/" + owner + "/" + repo;
const api = "https://api.github.com";

export function livePublishing(url, env) {
  return (
    url.origin === "https://nikhiladiga.in" &&
    env.STUDIO_PUBLISH === "enabled" &&
    Boolean(env.STUDIO_APP_ID && env.STUDIO_INSTALLATION_ID && env.STUDIO_PRIVATE_KEY)
  );
}

// Credentials and the destination repository never come from the browser.
export async function github(env) {
  const now = Math.floor(Date.now() / 1000);
  const key = await importPKCS8(env.STUDIO_PRIVATE_KEY.replaceAll("\\n", "\n"), "RS256");
  const jwt = await new SignJWT({})
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(env.STUDIO_APP_ID)
    .setIssuedAt(now - 60)
    .setExpirationTime(now + 480)
    .sign(key);

  async function request(token, path, body, optional = false) {
    const result = await fetch(api + path, {
      method: body ? "POST" : "GET",
      // Workers support manual redirects. The response.ok check below rejects 3xx.
      redirect: "manual",
      headers: {
        Authorization: "Bearer " + token,
        "User-Agent": "nikhiladiga-studio",
        "Content-Type": "application/json",
        Accept: "application/vnd.github+json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (optional && result.status === 404) return null;
    requirePublish(
      result.ok,
      "GitHub request failed (" + result.status + "). Check the app permissions and repository settings.",
      502,
    );
    return result.json();
  }
  const installation = await request(
    jwt,
    "/app/installations/" + env.STUDIO_INSTALLATION_ID + "/access_tokens",
    {
      repositories: [repo],
      permissions: { contents: "write", pull_requests: "write", actions: "read" },
    },
  );
  const rest = (path, body, optional) => request(installation.token, base + path, body, optional);
  return { rest };
}

function base64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let encoded = "";
  // Multiples of three avoid padding between chunks.
  for (let i = 0; i < bytes.length; i += 24576)
    encoded += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
  return encoded;
}

export async function prepareCommit(client, plan, previous, readImage) {
  const parent = await client.rest("/commits/master");
  const existing = await client.rest("/contents/" + plan.directory + "?ref=" + parent.sha, undefined, true);
  const index = Array.isArray(existing) && existing.find((file) => file.name === "index.md");
  requirePublish(
    previous ? index?.sha === previous.sha : existing === null,
    "The article already exists or changed on master. Review it before publishing.",
  );
  const tree = [];
  function add(name, sha) {
    tree.push({ path: plan.directory + "/" + name, type: "blob", mode: "100644", sha });
  }
  const article = await client.rest("/git/blobs", { content: plan.source, encoding: "utf-8" });
  add("index.md", article.sha);
  for (const name of plan.images) {
    const bytes = await readImage(name);
    const blob = await client.rest("/git/blobs", { content: base64(bytes), encoding: "base64" });
    const old = existing?.find((file) => file.name === name);
    requirePublish(!old || old.sha === blob.sha, "An image changed on master. Review it before publishing.");
    add(name, blob.sha);
  }
  const next = await client.rest("/git/trees", { base_tree: parent.commit.tree.sha, tree });
  requirePublish(next.sha !== parent.commit.tree.sha, "The article already matches the published version.");
  const commit = await client.rest("/git/commits", {
    message: "Publish article: " + plan.id,
    parents: [parent.sha],
    tree: next.sha,
  });
  return { head: commit.sha, next: { sha: article.sha, date: plan.pubDate } };
}

export async function findPull(client, job) {
  const pulls = await client.rest("/pulls?state=all&base=master&head=" + owner + ":" + job.branch);
  return pulls[0];
}

export async function openPull(client, job) {
  const ref = await client.rest("/git/ref/heads/" + job.branch, undefined, true);
  if (!ref) {
    await client.rest("/git/refs", { ref: "refs/heads/" + job.branch, sha: job.head });
  } else {
    requirePublish(ref.object.sha === job.head, "The publishing branch was changed outside Studio.");
    const existing = await findPull(client, job);
    if (existing) return existing;
  }
  return client.rest("/pulls", {
    title: "Publish article: " + job.id,
    head: job.branch,
    base: "master",
    body: "Prepared by Studio. Publishes only the reviewed article and its referenced images.",
  });
}

export async function progress(client, job) {
  const pull = await client.rest("/pulls/" + job.pr);
  if (!pull.merged && pull.state === "closed")
    return { phase: "closed", message: "The PR was closed without merging. Your draft is safe." };
  if (pull.head.sha !== job.head || pull.base.ref !== "master")
    return { phase: "attention", message: "The pull request changed outside Studio. Review it on GitHub." };
  const sha = pull.merged ? pull.merge_commit_sha : job.head;
  const event = pull.merged ? "push" : "pull_request";
  const { workflow_runs: runs } = await client.rest(
    "/actions/workflows/ci.yml/runs?head_sha=" + sha + "&event=" + event,
  );
  const run = runs.find((r) => r.head_sha === sha && r.head_branch === (pull.merged ? "master" : job.branch));
  if (run?.status === "completed" && run.conclusion !== "success") {
    return {
      phase: "failed",
      message: pull.merged
        ? "Deployment did not finish. Check the master workflow and rerun it on GitHub."
        : "Checks did not pass. Rerun them or close this PR before publishing a new revision.",
    };
  }
  if (pull.merged) {
    if (run?.conclusion === "success") return { phase: "published", published: job.next, message: "" };
    return { phase: "deploying", message: "Merged. Waiting for the Cloudflare deployment." };
  }
  if (pull.mergeable === false)
    return { phase: "attention", message: "Resolve the merge conflict on GitHub." };
  if (run?.conclusion === "success")
    return { phase: "ready", message: "Checks passed. Review and merge the PR on GitHub to deploy." };
  return { phase: "building", message: "Waiting for GitHub checks. Merge on GitHub when ready." };
}
