const $ = (id) => document.getElementById(id);
const labels = {
  preparing: "Creating PR…",
  retry: "PR creation interrupted",
  building: "Checking PR…",
  ready: "Ready to merge",
  deploying: "Deploying…",
  attention: "Review required",
  failed: "Workflow failed",
  published: "Published",
  closed: "PR closed",
};

export function publishing(post, hosted, api, save, warn) {
  const review = $("review");
  const dialog = $("release");
  const publish = $("publish");
  const errorText = $("release-error");
  const banner = $("publication");
  let timer;
  let generation = 0;
  review.hidden = false;

  const request = (action, revision = post.revision) => api(action + "/" + post.id, { revision });
  function showRetry(message = "") {
    errorText.textContent = message;
    errorText.hidden = !message;
    publish.disabled = false;
    publish.textContent = message ? "Retry creating PR" : "Create PR";
  }
  function display({ job }) {
    clearTimeout(timer);
    banner.hidden = !job;
    if (!job) return;
    const label = document.createElement("strong");
    label.textContent = labels[job.phase];
    banner.replaceChildren(label, " " + job.message);
    if (job.phase === "published") {
      banner.append(" ", link("View article", "/articles/" + post.id + "/"));
      if (!job.current) banner.append(" · Newer changes remain private.");
    }
    if (job.pr)
      banner.append(
        " ",
        link("PR #" + job.pr, "https://github.com/Nikhiladiga/dev-portfolio/pull/" + job.pr),
      );
    if (["preparing", "building", "deploying"].includes(job.phase)) {
      timer = setTimeout(track, 15000);
    } else if (job.pr && job.phase !== "published" && job.phase !== "closed") {
      const refresh = document.createElement("button");
      refresh.textContent = "Check status";
      refresh.onclick = track;
      banner.append(refresh);
    }
  }
  function link(text, href) {
    const a = document.createElement("a");
    a.textContent = text;
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  async function track() {
    const attempt = ++generation;
    try {
      const result = await request("track");
      if (attempt === generation) display(result);
    } catch (error) {
      if (attempt === generation) {
        warn(error.message);
        timer = setTimeout(track, 60000);
      }
    }
  }

  review.onclick = async () => {
    review.disabled = true;
    try {
      await save();
      const result = await request("review");
      const { plan, live, job } = result;
      display(result);
      $("release-name").textContent = post.title;
      $("release-url").textContent = plan.url;
      $("release-summary").textContent =
        "1 article · " + plan.images.length + (plan.images.length === 1 ? " image" : " images");
      $("release-dir").textContent = plan.directory + "/";
      $("release-files").replaceChildren(
        ...["index.md", ...plan.images].map((name) => {
          const item = document.createElement("li");
          item.textContent = name;
          return item;
        }),
      );
      $("release-source").textContent = plan.source;
      const ready =
        !job || ["retry", "closed"].includes(job.phase) || (job.phase === "published" && !job.current);
      $("release-note").textContent = !live
        ? "Local review only. No files will be sent to GitHub and your site will stay unchanged."
        : !ready
          ? labels[job.phase] + ". " + job.message
          : "Creating a PR makes these files public on GitHub immediately. Your site updates when you merge the PR.";
      publish.hidden = !live || !ready;
      showRetry(job?.phase === "retry" ? job.message : "");
      publish.onclick = async () => {
        publish.disabled = true;
        publish.textContent = labels.preparing;
        errorText.hidden = true;
        generation++;
        clearTimeout(timer);
        try {
          const result = await request("publish", plan.revision);
          display(result);
          if (result.job?.phase === "retry") return showRetry(result.job.message);
          dialog.close();
        } catch (error) {
          showRetry(error.message);
          await track();
        }
      };
      dialog.showModal();
    } catch (error) {
      warn(error.message);
    } finally {
      review.disabled = false;
    }
  };
  if (hosted) track();
}
