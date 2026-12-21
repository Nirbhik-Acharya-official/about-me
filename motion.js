const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const nativeTimeline = CSS.supports("animation-timeline: view()") && CSS.supports("animation-range: contain");

if (!nativeTimeline && Element.prototype.getAnimations) {
  const chapters = [...document.querySelectorAll(".chapter")];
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

    scenes.forEach(({ animations }, index) => {
      animations.forEach(({ animation, duration }) => {
        animation.currentTime = progress[index] * duration;
      });
    });
  }

  function requestFrame() {
    if (frame === null) frame = requestAnimationFrame(renderScroll);
  }

  function applyMotionPreference() {
    document.documentElement.classList.toggle("scroll-fallback", !motionPreference.matches);

    if (motionPreference.matches) {
      removeEventListener("scroll", requestFrame);
      removeEventListener("resize", requestFrame);
      scenes = [];
      return;
    }

    scenes = chapters.map((chapter) => ({
      chapter,
      animations: [...chapter.querySelectorAll(".stage-motion")].flatMap((element) =>
        element.getAnimations().map((animation) => ({
          animation,
          duration: animation.effect.getComputedTiming().duration,
        })),
      ),
    }));

    addEventListener("scroll", requestFrame, { passive: true });
    addEventListener("resize", requestFrame);
    requestFrame();
  }

  motionPreference.addEventListener("change", applyMotionPreference);
  applyMotionPreference();
}
