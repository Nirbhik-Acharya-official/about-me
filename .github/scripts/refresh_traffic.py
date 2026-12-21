"""Publish GitHub's current 14-day view totals for public repositories only."""

import base64
from datetime import datetime, timezone
import json
import os
import sys
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

API = "https://api.github.com"
BRANCH = "project-traffic"
FILENAME = "repository-traffic.json"
PAGE_SIZE = 100


def github(path, token, *, method="GET", payload=None):
    request = Request(
        API + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        method=method,
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "X-GitHub-Api-Version": "2022-11-28",
        },
    )
    with urlopen(request, timeout=15) as response:
        return json.load(response)


def get_public_views(owner, token):
    views = {}
    page = 1
    account = quote(owner, safe="")
    while True:
        repositories = github(
            f"/users/{account}/repos?type=owner&per_page={PAGE_SIZE}&page={page}",
            token,
        )
        for repository in repositories:
            if repository.get("visibility") != "public":
                continue
            name = repository["name"]
            try:
                traffic = github(
                    f"/repos/{account}/{quote(name, safe='')}/traffic/views", token
                )
            except HTTPError as error:
                raise RuntimeError(
                    f"GitHub returned {error.code} for {name}. "
                    "Check the traffic token's repository access and Administration read permission."
                ) from None
            views[name] = traffic["count"]
        if len(repositories) < PAGE_SIZE:
            return views
        page += 1


def publish(repo, source_sha, token, views):
    ref = f"/repos/{repo}/git/ref/heads/{BRANCH}"
    try:
        github(ref, token)
    except HTTPError as error:
        if error.code != 404:
            raise
        github(
            f"/repos/{repo}/git/refs",
            token,
            method="POST",
            payload={"ref": f"refs/heads/{BRANCH}", "sha": source_sha},
        )

    path = f"/repos/{repo}/contents/{FILENAME}"
    snapshot = {
        "windowDays": 14,
        "updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "views": views,
    }
    payload = {
        "branch": BRANCH,
        "message": "Refresh public repository traffic totals",
        "content": base64.b64encode(json.dumps(snapshot, sort_keys=True).encode()).decode(),
    }
    try:
        payload["sha"] = github(f"{path}?ref={BRANCH}", token)["sha"]
    except HTTPError as error:
        if error.code != 404:
            raise
    github(path, token, method="PUT", payload=payload)


def main():
    traffic_token = os.environ.get("TRAFFIC_TOKEN")
    if not traffic_token:
        sys.exit("Set the T3_CODE_1 repository Actions secret before refreshing views.")

    repo = os.environ["GITHUB_REPOSITORY"]
    owner, _ = repo.split("/", 1)
    views = get_public_views(owner, traffic_token)
    publish(repo, os.environ["GITHUB_SHA"], os.environ["PUBLISH_TOKEN"], views)
    print(f"Published 14-day view totals for {len(views)} public repositories.")


if __name__ == "__main__":
    main()
