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

showRepositories(knownProjects);

Promise.allSettled([loadRepositories(), loadViews()]).then(([projects, traffic]) => {
  const repositories = projects.status === "fulfilled" ? projects.value : knownProjects;
  const snapshot = traffic.status === "fulfilled" ? traffic.value : null;
  showRepositories(repositories, snapshot);

  if (projects.status === "rejected" || !repositories.length) {
    repositoryStatus.textContent = repositories.length
      ? "GitHub couldn’t load live stars. You can still explore the featured projects."
      : "No public repositories to show.";
    repositoryStatus.hidden = false;
  }
  if (!repositories.length) return;

  viewsStatus.textContent = snapshot
    ? `GitHub views cover the last 14 days · Updated ${formatUpdate.format(snapshot.updated)}`
    : "GitHub view counts are currently unavailable.";
  viewsStatus.hidden = false;
});
