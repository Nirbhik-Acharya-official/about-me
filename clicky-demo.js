const clickyDialog = document.querySelector("#clicky-demo");
const clickyStage = clickyDialog.querySelector(".clicky-stage");
const clickyMarker = clickyDialog.querySelector(".clicky-marker");
const clickyResponse = clickyDialog.querySelector(".clicky-response");
const clickyPrompts = [...clickyDialog.querySelectorAll("[data-clicky-target]")];
const clickyPanels = [...clickyDialog.querySelectorAll("[data-clicky-panel]")];
const clickyPrefersStill = matchMedia("(prefers-reduced-motion: reduce)");

const clickyAnswers = {
  overview: "Here’s the overview. OpenClicky uses the screen as context and points at the part of the interface it’s talking about.",
  source: "Here’s the source link. It opens the OpenClicky Custom repository on GitHub.",
  stats: "Here’s where the portfolio displays GitHub stars and rolling 14-day views.",
};

let clickyLauncher;
let selectedPanel;
let markerFlight;

function updateClickyStats() {
  const metrics = [...clickyLauncher.closest(".repo-chapter").querySelectorAll(".repo-metrics span")];
  clickyDialog.querySelector("#clicky-demo-stats").textContent = metrics.length
    ? metrics.map((metric) => metric.textContent).join(" · ")
    : "See stars and 14-day views in the project chapter.";
}

function positionClickyMarker(animate = false) {
  if (!selectedPanel || !clickyDialog.open) return;

  const stage = clickyStage.getBoundingClientRect();
  const target = selectedPanel.getBoundingClientRect();
  const end = `translate(${target.right - stage.left - 28}px, ${target.top - stage.top + 14}px)`;
  const start = clickyMarker.hidden
    ? `translate(${stage.width * .56}px, ${stage.height * .35}px)`
    : getComputedStyle(clickyMarker).transform;

  markerFlight?.cancel();
  clickyMarker.hidden = false;
  clickyMarker.style.transform = end;
  if (animate && !clickyPrefersStill.matches && typeof clickyMarker.animate === "function") {
    markerFlight = clickyMarker.animate(
      [{ transform: start }, { transform: end }],
      { duration: 480, easing: "cubic-bezier(.23, 1, .32, 1)" },
    );
  }
}

document.addEventListener("click", (event) => {
  const launcher = event.target.closest("[data-clicky-open]");
  if (!launcher || clickyDialog.open) return;

  clickyLauncher = launcher;
  updateClickyStats();
  clickyDialog.showModal();
});

clickyDialog.addEventListener("click", (event) => {
  const prompt = event.target.closest("[data-clicky-target]");
  if (!prompt) return;

  const choice = prompt.dataset.clickyTarget;
  if (choice === "stats") updateClickyStats();
  selectedPanel = clickyPanels.find((panel) => panel.dataset.clickyPanel === choice);
  for (const button of clickyPrompts) button.setAttribute("aria-pressed", String(button === prompt));
  for (const panel of clickyPanels) panel.toggleAttribute("data-pointed", panel === selectedPanel);
  clickyResponse.textContent = clickyAnswers[choice];
  positionClickyMarker(true);
});

addEventListener("resize", () => positionClickyMarker(), { passive: true });
clickyPrefersStill.addEventListener("change", () => positionClickyMarker());
clickyDialog.addEventListener("close", () => {
  markerFlight?.cancel();
  selectedPanel = undefined;
  clickyMarker.hidden = true;
  for (const button of clickyPrompts) button.setAttribute("aria-pressed", "false");
  for (const panel of clickyPanels) panel.removeAttribute("data-pointed");
  clickyResponse.textContent = "Choose a sample prompt to get started.";
  clickyLauncher?.focus({ preventScroll: true });
});
