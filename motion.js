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

const hardwareFilm = document.querySelector("[data-film-src]");

if (hardwareFilm) {
  const chapter = hardwareFilm.closest(".chapter");
  const screen = hardwareFilm.closest(".screen");
  const progressLine = screen.querySelector(".machine-progress i");
  const poster = screen.querySelector(".machine-media img");
  const openPoster = poster.getAttribute("src");
  const sources = [
    ['video/mp4; codecs="avc1.64001f"', hardwareFilm.dataset.filmSrc],
    ['video/webm; codecs="vp9"', hardwareFilm.dataset.webmSrc],
  ].filter(([type]) => hardwareFilm.canPlayType(type));
  const observeVisibility = "IntersectionObserver" in window;
  let enabled = false;
  let nearby = false;
  let frame = null;

  function syncFilm() {
    frame = null;
    if (!enabled) return;

    const bounds = chapter.getBoundingClientRect();
    if (bounds.bottom < -innerHeight / 2 || bounds.top > innerHeight * 1.5) return;

    if (!hardwareFilm.hasAttribute("src")) {
      hardwareFilm.preload = "auto";
      hardwareFilm.src = sources.shift()[1];
      return;
    }
    if (!Number.isFinite(hardwareFilm.duration) || hardwareFilm.seeking) return;

    const travel = Math.max(1, bounds.height - screen.offsetHeight);
    const progress = Math.max(0, Math.min(1, -bounds.top / travel));
    progressLine.style.transform = `scaleX(${progress})`;
    const targetTime = progress * (hardwareFilm.duration - 1 / 30);
    if (Math.abs(hardwareFilm.currentTime - targetTime) >= 1 / 60) {
      hardwareFilm.currentTime = targetTime;
    } else if (hardwareFilm.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      hardwareFilm.setAttribute("data-ready", "");
    }
  }

  function scheduleFilm() {
    if (enabled && (!observeVisibility || nearby) && frame === null) {
      frame = requestAnimationFrame(syncFilm);
    }
  }

  function applyFilmPreference() {
    enabled = !motionPreference.matches && (sources.length > 0 || hardwareFilm.hasAttribute("src"));
    chapter.toggleAttribute("data-scrubbing", enabled);
    poster.src = enabled ? poster.dataset.closedSrc : openPoster;
    scheduleFilm();
  }

  if (observeVisibility) {
    new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      scheduleFilm();
    }, { rootMargin: "50% 0px" }).observe(chapter);
  }
  for (const event of ["loadedmetadata", "loadeddata", "seeked"]) {
    hardwareFilm.addEventListener(event, scheduleFilm);
  }
  hardwareFilm.addEventListener("error", () => {
    hardwareFilm.removeAttribute("data-ready");
    hardwareFilm.removeAttribute("src");
    applyFilmPreference();
  });
  addEventListener("scroll", scheduleFilm, { passive: true });
  addEventListener("resize", scheduleFilm);
  motionPreference.addEventListener("change", applyFilmPreference);
  applyFilmPreference();
}
