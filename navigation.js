(() => {
  const header = document.querySelector(".site-header");
  const progress = header.querySelector(".scroll-progress");
  const links = [...header.querySelectorAll("nav a")];
  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const listeners = new AbortController();
  const { signal } = listeners;
  let lenis;
  let active;
  let maxScroll = 0;
  let starts = [];
  let frame = 0;

  function paint() {
    frame = 0;
    const position = window.scrollY;
    const fraction = maxScroll ? Math.min(1, Math.max(0, position / maxScroll)) : 0;
    progress.style.transform = `scaleX(${fraction})`;
    const index = Math.max(0, starts.findLastIndex((edge) => edge <= position + header.offsetHeight + 24));
    if (active === index) return;
    links[active]?.removeAttribute("aria-current");
    links[index].setAttribute("aria-current", "location");
    active = index;
  }

  function requestPaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function measure() {
    document.documentElement.style.setProperty("--header-height", `${header.offsetHeight}px`);
    maxScroll = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    starts = sections.map((section) => section.getBoundingClientRect().top + window.scrollY);
    requestPaint();
  }

  function tick(seconds) {
    lenis?.raf(seconds * 1000);
  }

  function setupScroll() {
    if (lenis) {
      window.gsap.ticker.remove(tick);
      lenis.destroy();
      lenis = undefined;
    }
    if (preference.matches || !window.Lenis || !window.gsap || !window.ScrollTrigger) return;
    lenis = new Lenis({
      autoRaf: false,
      lerp: .12,
      prevent: (node) => node instanceof Element && Boolean(node.closest("dialog")),
    });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
  }

  function updateLock() {
    if (document.querySelector("dialog[open]")) lenis?.stop();
    else lenis?.start();
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor || anchor.hash.length < 2) return;
    const target = document.getElementById(anchor.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    if (location.hash !== anchor.hash) history.pushState(null, "", anchor.hash);
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    if (lenis && event.detail > 0) {
      lenis.scrollTo(target, { offset: target === document.body ? 0 : -header.offsetHeight - 12 });
    } else if (lenis) {
      lenis.scrollTo(target, { immediate: true, offset: target === document.body ? 0 : -header.offsetHeight - 12 });
    } else {
      target.scrollIntoView();
    }
  }, { signal });

  const sizes = new ResizeObserver(measure);
  sizes.observe(header);
  sizes.observe(document.querySelector("main"));
  const dialogState = new MutationObserver(updateLock);
  document.querySelectorAll("dialog").forEach((dialog) => dialogState.observe(dialog, { attributeFilter: ["open"] }));
  preference.addEventListener("change", () => { setupScroll(); updateLock(); }, { signal });
  addEventListener("scroll", requestPaint, { passive: true, signal });
  window.ScrollTrigger?.addEventListener("refresh", measure);
  addEventListener("pagehide", (event) => {
    if (event.persisted) return;
    listeners.abort();
    sizes.disconnect();
    dialogState.disconnect();
    window.ScrollTrigger?.removeEventListener("refresh", measure);
    window.gsap?.ticker.remove(tick);
    lenis?.destroy();
    cancelAnimationFrame(frame);
  }, { signal });
  setupScroll();
  measure();
})();
