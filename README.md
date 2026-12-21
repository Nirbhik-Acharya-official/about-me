# Nirbhik Acharya

A static personal site about Nirbhik, School Link, volunteering at Bhasa Academy, and his public GitHub projects.

Open `index.html` from the project root to view the site locally. Serve the site over HTTP to try the interactive Flipper model. The site can be deployed to any static host without a build step.

The GitHub section loads public repositories and current star counts from GitHub and keeps the links in `index.html` available if the request fails. Socials and contact links live in `index.html`.

The Flipper One hardware film and stills are monochrome renders of the [Flipper Devices B.1 enclosure CAD](https://github.com/flipperdevices/flipperone-mechanics/tree/8d90ad86b3ed2e83e5cf20c538233c9a09dadb8f/CURRENT/B.1). The render was prepared on December 21, 2026 by tessellating the source CAD and animating the original enclosure pieces without changing their geometry. The hardware source is available under [CERN-OHL-P-2.0](assets/flipper-one-LICENSE.txt).

The interactive enclosure uses the same tessellated CAD and a locally bundled subset of [Three.js](assets/three-LICENSE.txt). Its button sounds are synthesized in the browser. The OpenClicky launch sequence animates two real interface captures from the [OpenClicky fork](https://github.com/Nirbhik-Acharya-official/openclicky-custom/tree/e9eb06a29ff5cd82033d032238f51a936168b05a/captures), which includes the [original MIT notice](assets/openclicky-LICENSE.txt).

The **Refresh repository views** GitHub Actions workflow publishes GitHub's rolling 14-day view totals every six hours to the `project-traffic` branch. It uses the repository Actions secret `T3_CODE_1`, a fine-grained GitHub token with **Administration: Read-only** access to the public repositories in the portfolio. The workflow also runs when its configuration or script changes on `main`. The browser reads only the dated snapshot of public totals and never receives a token.
