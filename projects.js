const account = "Nirbhik-Acharya-official";
const repositoryList = document.querySelector("#repository-list");
const repositoryChapters = document.querySelector("#repository-chapters");
const chapterTemplate = document.querySelector("#repository-chapter-template");
const projectArt = new Map([
  ["about-me", "portfolio"],
  ["openclicky-custom", "pointer"],
  ["flipper-one-mac-demo", "machine"],
]);
const knownProjects = [...repositoryList.children].map((item) => ({
  name: item.dataset.repository,
  title: item.querySelector("h3").textContent,
  description: item.querySelector("p").textContent,
}));
const projectDetails = new Map(knownProjects.map((project) => [project.name, project]));
const repositoryStatus = document.querySelector("#repository-status");
const viewsStatus = document.querySelector("#repository-views-status");
const formatNumber = new Intl.NumberFormat(document.documentElement.lang);
const formatUpdate = new Intl.DateTimeFormat(document.documentElement.lang, {
  dateStyle: "medium",
  timeStyle: "short",
});

const activity = document.querySelector("#repository-activity");
const activityStatus = activity.querySelector("[role='status']");
const activityChart = activity.querySelector("ol");
const cacheTtl = 15 * 60 * 1000;
const staleTtl = 24 * 60 * 60 * 1000;
const day = 24 * 60 * 60 * 1000;

async function loadCached(key, fetchData, onState) {
  const storageKey = `portfolio:github:v1:${key}`;
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // Storage can be disabled or cleared while the portfolio is open.
  }

  const age = Date.now() - saved?.at;
  const hasCache = age >= 0 && age < staleTtl && Array.isArray(saved?.data);
  if (hasCache) onState(saved.data, age < cacheTtl ? "cached" : "refreshing");
  if (hasCache && age < cacheTtl) return;

  try {
    const data = await fetchData();
    try {
      localStorage.setItem(storageKey, JSON.stringify({ at: Date.now(), data }));
    } catch {
      // The response is still usable if storage is full.
    }
    onState(data, "live");
  } catch {
    onState(hasCache ? saved.data : null, hasCache ? "stale" : "error");
  }
}

async function loadActivity() {
  const response = await fetch(`https://api.github.com/users/${account}/events/public?per_page=100`, {
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
  const events = await response.json();
  if (!Array.isArray(events)) throw new Error("Invalid GitHub events");
  return events.map((event) => Date.parse(event.created_at)).filter(Number.isFinite);
}

function showActivity(timestamps, state) {
  if (!timestamps) {
    activityStatus.textContent = "GitHub activity is currently unavailable.";
    return;
  }

  const today = Math.floor(Date.now() / day) * day;
  const counts = Array(14).fill(0);
  for (const timestamp of timestamps) {
    const index = 13 - Math.floor((today - Math.floor(timestamp / day) * day) / day);
    if (index >= 0 && index < counts.length) counts[index] += 1;
  }

  const date = new Intl.DateTimeFormat(document.documentElement.lang, {
    month: "short", day: "numeric", timeZone: "UTC",
  });
  const peak = Math.max(1, ...counts);
  activityChart.replaceChildren(...counts.map((count, index) => {
    const label = `${date.format(today - (13 - index) * day)} · ${count} ${count === 1 ? "event" : "events"}`;
    const item = document.createElement("li");
    item.title = label;
    const text = document.createElement("span");
    text.className = "visually-hidden";
    text.textContent = label;
    const bar = document.createElement("span");
    bar.className = "activity-bar";
    bar.setAttribute("aria-hidden", "true");
    bar.style.transform = `scaleY(${Math.max(.025, count / peak)})`;
    item.append(text, bar);
    return item;
  }));
  activity.querySelector(".activity-range").replaceChildren(
    date.format(today - 13 * day), " – ", date.format(today), " (UTC)",
  );
  activityChart.hidden = false;
  const total = counts.reduce((sum, count) => sum + count, 0);
  const note = {
    cached: " · Cached",
    refreshing: " · Refreshing cached activity…",
    stale: " · Cached data, refresh unavailable",
  }[state] || "";
  activityStatus.textContent = `${total} public ${total === 1 ? "event" : "events"} in the last 14 days${note}`;
}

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
    if (!Array.isArray(batch)) throw new Error("Invalid GitHub repositories");
    repositories.push(...batch.map(({ name, description, language, stargazers_count }) =>
      ({ name, description, language, stargazers_count })));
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

function createChapter(repository) {
  const chapter = chapterTemplate.content.firstElementChild.cloneNode(true);
  chapter.dataset.repository = repository.name;
  chapter.id = `repo-${repository.name}`;
  const heading = chapter.querySelector("h3");
  heading.id = `${chapter.id}-title`;
  chapter.setAttribute("aria-labelledby", heading.id);

  const art = projectArt.get(repository.name) || "source";
  chapter.classList.add(`repo-${art}`);
  const visual = chapter.querySelector(".repo-visual");
  visual.append(document.getElementById(`repo-art-${art}`).content.cloneNode(true));
  if (art === "source") visual.querySelector("span").textContent = repository.language || "Source";
  if (art === "pointer") {
    visual.removeAttribute("aria-hidden");
    visual.setAttribute("role", "img");
    visual.setAttribute("aria-label", "OpenClicky expands from a compact bar into its macOS panel.");
    const demo = document.createElement("button");
    demo.type = "button";
    demo.className = "button device-launch clicky-launch";
    demo.dataset.clickyOpen = "";
    demo.textContent = "Try OpenClicky";
    chapter.querySelector(".screen-copy").append(demo);
  }
  if (art === "machine") {
    visual.removeAttribute("aria-hidden");
    visual.setAttribute("role", "img");
    visual.setAttribute("aria-label", "Flipper One rotates, opens to reveal its rear expansion bay, then reassembles.");
    const credit = document.createElement("a");
    credit.className = "machine-credit";
    credit.href = "https://github.com/flipperdevices/flipperone-mechanics/tree/8d90ad86b3ed2e83e5cf20c538233c9a09dadb8f/CURRENT/B.1";
    credit.textContent = "Flipper Devices enclosure CAD";
    const demo = document.createElement("button");
    demo.type = "button";
    demo.className = "button device-launch";
    demo.dataset.deviceOpen = "";
    demo.textContent = "Try the 3D Flipper";
    chapter.querySelector(".screen-copy").append(demo, credit);
  }

  chapter.querySelector(".button").href = `https://github.com/${account}/${encodeURIComponent(repository.name)}`;
  return chapter;
}

function updateChapter(chapter, repository, traffic) {
  const details = projectDetails.get(repository.name);
  const summary = chapter.querySelector(".repo-summary");
  chapter.querySelector("h3").textContent = details?.title || repository.name;
  summary.textContent = details?.description || repository.description || "";
  summary.hidden = !summary.textContent;

  const metrics = chapter.querySelector(".repo-metrics");
  metrics.replaceChildren();
  const counts = [
    [repository.stargazers_count, "star"],
    [traffic?.views[repository.name], "view"],
  ];
  for (const [count, label] of counts) {
    if (!Number.isSafeInteger(count) || count < 0) continue;
    const metric = document.createElement("span");
    metric.textContent = `${formatNumber.format(count)} ${label}${count === 1 ? "" : "s"}`;
    metrics.append(metric);
  }
  metrics.hidden = !metrics.childElementCount;
}

function createIndexEntry(repository) {
  const item = document.createElement("li");
  item.dataset.repository = repository.name;
  const link = document.createElement("a");
  link.className = "repo-jump";
  link.href = `#repo-${repository.name}`;
  link.textContent = projectDetails.get(repository.name)?.title || repository.name;
  item.append(link);
  return item;
}

function orderChildren(parent, items) {
  const retained = new Set(items);
  for (const child of [...parent.children]) {
    if (!retained.has(child)) child.remove();
  }
  items.forEach((item, index) => {
    if (parent.children[index] !== item) parent.insertBefore(item, parent.children[index] || null);
  });
}

function showRepositories(repositories, traffic) {
  const currentChapters = new Map([...repositoryChapters.children].map((chapter) => [chapter.dataset.repository, chapter]));
  const currentIndex = new Map([...repositoryList.children]
    .filter((item) => item.firstElementChild.classList.contains("repo-jump"))
    .map((item) => [item.dataset.repository, item]));
  const chapters = [];
  const indexEntries = [];

  for (const repository of repositories) {
    const chapter = currentChapters.get(repository.name) || createChapter(repository);
    updateChapter(chapter, repository, traffic);
    chapters.push(chapter);
    indexEntries.push(currentIndex.get(repository.name) || createIndexEntry(repository));
  }

  orderChildren(repositoryChapters, chapters);
  orderChildren(repositoryList, indexEntries);
  repositoryList.classList.add("repos-enhanced");
}

let repositories = knownProjects;
let snapshot;
showRepositories(repositories);
repositoryStatus.hidden = false;
repositoryStatus.textContent = "Loading GitHub stars…";

loadCached("repos", loadRepositories, (items, state) => {
  repositories = items?.length ? items : knownProjects;
  showRepositories(repositories, snapshot);
  repositoryStatus.hidden = state === "live" && Boolean(items?.length);
  repositoryStatus.textContent = {
    cached: "Showing cached GitHub stars.",
    refreshing: "Refreshing cached GitHub stars…",
    stale: "Showing cached GitHub stars. Refresh unavailable.",
    error: "GitHub couldn’t load live stars. You can still explore the featured projects.",
  }[state] || "No public repositories returned. Showing featured projects.";
});

loadViews().then((traffic) => {
  snapshot = traffic;
  showRepositories(repositories, snapshot);
  viewsStatus.textContent = `GitHub views cover the last 14 days · Updated ${formatUpdate.format(snapshot.updated)}`;
}).catch(() => {
  viewsStatus.textContent = "GitHub view counts are currently unavailable.";
}).finally(() => {
  viewsStatus.hidden = false;
});

loadCached("activity", loadActivity, showActivity);
