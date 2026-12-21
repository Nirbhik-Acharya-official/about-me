const account = "Nirbhik-Acharya-official";
const repositoryList = document.querySelector("#repository-list");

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

function repositoryCard(repository) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.className = "repo";
  link.href = `https://github.com/${account}/${encodeURIComponent(repository.name)}`;

  const title = document.createElement("h4");
  title.textContent = repository.name;
  link.append(title);

  if (repository.description) {
    const description = document.createElement("p");
    description.textContent = repository.description;
    link.append(description);
  }

  const details = [repository.language, repository.fork && "Fork", repository.archived && "Archived"].filter(Boolean);
  if (details.length) {
    const metadata = document.createElement("span");
    metadata.className = "repo-meta";
    metadata.textContent = details.join(" · ");
    link.append(metadata);
  }

  item.append(link);
  return item;
}

loadRepositories()
  .then((repositories) => {
    if (repositories.length && !repositoryList.contains(document.activeElement)) {
      repositoryList.replaceChildren(...repositories.map(repositoryCard));
    }
  })
  .catch(() => {
    // Keep the server-independent repository links if GitHub cannot be reached.
  });
