const account = "Nirbhik-Acharya-official";
const repositoryList = document.querySelector("#repository-list");
const repositoryStatus = document.querySelector("#repository-status");
const viewsStatus = document.querySelector("#repository-views-status");
const formatNumber = new Intl.NumberFormat(document.documentElement.lang);
const formatUpdate = new Intl.DateTimeFormat(document.documentElement.lang, {
  dateStyle: "medium",
  timeStyle: "short",
});

async function loadRepositories() {
  const repositories = [];
  const pageSize = 100;
  const signal = AbortSignal.timeout(7000);

  for (let page = 1; ; page += 1) {
    const response = await fetch(
      `https://api.github.com/users/${account}/repos?type=owner&sort=pushed&per_page=${pageSize}&page=${page}`,
      { signal },
    );
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

    const batch = await response.json();
    repositories.push(...batch);
    if (batch.length < pageSize) return repositories;
  }
}

async function loadViews() {
  const response = await fetch(
    `https://raw.githubusercontent.com/${account}/about-me/project-traffic/repository-traffic.json`,
    { signal: AbortSignal.timeout(5000) },
  );
  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

  const data = await response.json();
  const updated = new Date(data.updatedAt);
  if (data.windowDays !== 14 || !data.views || !Number.isFinite(updated.getTime())) {
    throw new Error("Invalid GitHub traffic snapshot");
  }
  return { views: data.views, updated };
}

function repositoryCard(repository, traffic) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.className = "repo";
  link.href = `https://github.com/${account}/${encodeURIComponent(repository.name)}`;

  const title = document.createElement("h3");
  title.textContent = repository.name;
  link.append(title);

  const description = repository.description || (repository.name === "about-me" ? "The source for this portfolio." : "");
  if (description) {
    const summary = document.createElement("p");
    summary.textContent = description;
    link.append(summary);
  }

  const meta = document.createElement("div");
  meta.className = "repo-meta";
  const metrics = document.createElement("div");
  metrics.className = "repo-metrics";

  if (Number.isSafeInteger(repository.stargazers_count) && repository.stargazers_count >= 0) {
    const count = repository.stargazers_count;
    const stars = document.createElement("span");
    stars.textContent = `${formatNumber.format(count)} ${count === 1 ? "star" : "stars"}`;
    metrics.append(stars);
  }

  const views = traffic?.views[repository.name];
  if (Number.isSafeInteger(views) && views >= 0) {
    const count = document.createElement("span");
    count.textContent = `${formatNumber.format(views)} ${views === 1 ? "view" : "views"}`;
    metrics.append(count);
  }

  const details = [repository.language, repository.fork && "Fork", repository.archived && "Archived"].filter(Boolean);
  if (details.length) {
    const labels = document.createElement("div");
    labels.textContent = details.join(" · ");
    meta.append(labels);
  }

  if (metrics.childElementCount) meta.prepend(metrics);
  if (meta.childElementCount) link.append(meta);

  item.append(link);
  return item;
}

function showStatus(message) {
  repositoryStatus.textContent = message;
  repositoryStatus.hidden = !message;
}

function showRepositories(repositories, traffic) {
  if (repositoryList.contains(document.activeElement)) {
    repositoryList.addEventListener("focusout", () => {
      requestAnimationFrame(() => showRepositories(repositories, traffic));
    }, { once: true });
    return;
  }

  repositoryList.replaceChildren(...repositories.map((repository) => repositoryCard(repository, traffic)));
  showStatus(repositories.length ? "" : "No public repositories to show.");
  if (!repositories.length) return;

  viewsStatus.textContent = traffic
    ? `GitHub views cover the last 14 days · Updated ${formatUpdate.format(traffic.updated)}`
    : "GitHub view counts are currently unavailable.";
  viewsStatus.hidden = false;
}

Promise.all([loadRepositories(), loadViews().catch(() => null)])
  .then(([repositories, traffic]) => showRepositories(repositories, traffic))
  .catch(() => {
    showStatus("GitHub couldn’t load live stars. You can still open these projects on GitHub.");
  });
