# Nirbhik Acharya

A static personal site about Nirbhik, School Link, volunteering at Bhasa Academy, and his public GitHub projects.

Open `index.html` from the project root to view the site locally. The site can also be served from any static host without a build step.

The GitHub section loads public repositories and current star counts from GitHub and keeps the links in `index.html` available if the request fails. Socials and contact links live in `index.html`.

The **Refresh repository views** GitHub Actions workflow publishes GitHub's rolling 14-day view totals every six hours to the `project-traffic` branch. It needs a repository Actions secret named `GITHUB_TRAFFIC_TOKEN` containing a fine-grained GitHub token with **Administration: Read-only** access to the public repositories in the portfolio. Set the secret and run the workflow manually for the first snapshot. The browser reads only the dated snapshot of public totals and never receives a token.
