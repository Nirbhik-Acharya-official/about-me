const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const nativeTimeline = CSS.supports("animation-timeline: view()") && CSS.supports("animation-range: contain");

if (!nativeTimeline && Element.prototype.getAnimations) {
  let frame = null;
  let scenes = [];

  function renderScroll() {
    frame = null;
    const viewportHeight = innerHeight;
    const progress = scenes.map(({ chapter }) => {
      const bounds = chapter.getBoundingClientRect();
      const travel = Math.max(1, bounds.height - viewportHeight);
      return Math.max(0, Math.min(1, -bounds.top / travel));
    });

    scenes.forEach((scene, index) => {
      if (scene.progress === progress[index]) return;
      scene.progress = progress[index];
      scene.animations.forEach(({ animation, duration }) => {
        animation.currentTime = progress[index] * duration;
      });
    });
  }

  function requestFrame() {
    if (frame === null) frame = requestAnimationFrame(renderScroll);
  }

  function refreshScenes() {
    scenes = [...document.querySelectorAll(".chapter")].map((chapter) => ({
      chapter,
      animations: [...chapter.querySelectorAll(".stage-motion")].flatMap((element) =>
        element.getAnimations().map((animation) => ({
          animation,
          duration: animation.effect.getComputedTiming().duration,
        })),
      ),
    }));
    requestFrame();
  }

  function applyMotionPreference() {
    document.documentElement.classList.toggle("scroll-fallback", !motionPreference.matches);

    if (motionPreference.matches) {
      removeEventListener("scroll", requestFrame);
      removeEventListener("resize", requestFrame);
      scenes = [];
      return;
    }

    refreshScenes();
    addEventListener("scroll", requestFrame, { passive: true });
    addEventListener("resize", requestFrame);
  }

  new MutationObserver(() => {
    if (!motionPreference.matches) refreshScenes();
  }).observe(document.querySelector("#repository-chapters"), { childList: true });
  motionPreference.addEventListener("change", applyMotionPreference);
  applyMotionPreference();
}

const hardwareCanvas = document.querySelector(".machine-canvas");

if (hardwareCanvas && "WebGL2RenderingContext" in window) {
  const chapter = hardwareCanvas.closest(".chapter");
  const screen = hardwareCanvas.closest(".screen");
  const progressLine = screen.querySelector(".machine-progress i");
  const poster = screen.querySelector(".machine-media img");
  const openPoster = poster.getAttribute("src");
  let frame = null;
  let renderModel;
  let loading = false;
  let failed = false;

  function renderHardware() {
    frame = null;
    if (failed || motionPreference.matches || document.querySelector("#device-viewer").open) return;

    const bounds = chapter.getBoundingClientRect();
    if (bounds.bottom < -innerHeight / 2 || bounds.top > innerHeight * 1.5) return;
    if (!renderModel) {
      if (loading) return;
      loading = true;
      import("./flipper-reveal.js")
        .then(({ prepareFlipperReveal }) => prepareFlipperReveal(hardwareCanvas))
        .then((render) => {
          renderModel = render;
          requestHardwareFrame();
        })
        .catch(useOpenStill);
      return;
    }

    const travel = Math.max(1, bounds.height - screen.offsetHeight);
    const progress = Math.max(0, Math.min(1, -bounds.top / travel));
    if (renderModel(progress)) hardwareCanvas.setAttribute("data-ready", "");
    progressLine.style.transform = `scaleX(${progress})`;
  }

  function requestHardwareFrame() {
    if (!failed && !motionPreference.matches && frame === null) {
      frame = requestAnimationFrame(renderHardware);
    }
  }

  function applyHardwarePreference() {
    const enabled = !failed && !motionPreference.matches;
    chapter.toggleAttribute("data-scrubbing", enabled);
    poster.src = enabled ? poster.dataset.closedSrc : openPoster;
    requestHardwareFrame();
  }

  function useOpenStill() {
    failed = true;
    hardwareCanvas.removeAttribute("data-ready");
    applyHardwarePreference();
  }

  hardwareCanvas.addEventListener("webglcontextlost", useOpenStill);
  addEventListener("scroll", requestHardwareFrame, { passive: true });
  addEventListener("resize", requestHardwareFrame);
  document.querySelector("#device-viewer").addEventListener("close", requestHardwareFrame);
  motionPreference.addEventListener("change", applyHardwarePreference);
  applyHardwarePreference();
}

const glowPreference = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
const glowSurface = document.querySelector("main");
const glowLayers = new WeakMap();
let currentGlow;
let glowFrame = null;

function clearGlow() {
  currentGlow?.layer.removeAttribute("data-visible");
  currentGlow = undefined;
  if (glowFrame !== null) cancelAnimationFrame(glowFrame);
  glowFrame = null;
}

function renderGlow() {
  glowFrame = null;
  if (!currentGlow) return;

  const glow = currentGlow;
  const rect = glow.screen.getBoundingClientRect();
  const targetX = glow.pointerX - rect.left;
  const targetY = glow.pointerY - rect.top;
  glow.x = (glow.x ?? targetX) + (targetX - (glow.x ?? targetX)) * .24;
  glow.y = (glow.y ?? targetY) + (targetY - (glow.y ?? targetY)) * .24;
  glow.layer.style.transform = `translate3d(${glow.x}px, ${glow.y}px, 0) translate(-50%, -50%)`;
  glow.layer.setAttribute("data-visible", "");

  if (Math.abs(glow.x - targetX) + Math.abs(glow.y - targetY) > .5) {
    glowFrame = requestAnimationFrame(renderGlow);
  }
}

glowSurface.addEventListener("pointermove", (event) => {
  if (!glowPreference.matches || event.pointerType !== "mouse") return;
  const screen = event.target.closest(".screen");
  if (!screen) {
    clearGlow();
    return;
  }
  if (currentGlow?.screen !== screen) {
    clearGlow();
    let layer = glowLayers.get(screen);
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "motion-glow";
      layer.setAttribute("aria-hidden", "true");
      screen.append(layer);
      glowLayers.set(screen, layer);
    }
    currentGlow = { screen, layer };
  }
  currentGlow.pointerX = event.clientX;
  currentGlow.pointerY = event.clientY;
  if (glowFrame === null) glowFrame = requestAnimationFrame(renderGlow);
}, { passive: true });
glowSurface.addEventListener("pointerleave", clearGlow);
glowPreference.addEventListener("change", clearGlow);
