(() => {
  if (!window.gsap || !window.ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);
  const media = gsap.matchMedia();
  const chapters = document.querySelector("#repository-chapters");
  const time = motionTiming;
  const { ease } = time;
  const played = new WeakSet();

  media.add({ reduced: "(prefers-reduced-motion: reduce)", full: "(prefers-reduced-motion: no-preference)" }, (context) => {
    const { reduced } = context.conditions;
    const listeners = new AbortController();
    const { signal } = listeners;
    const watched = new Map();
    let refreshFrame = 0;
    let revealHardware;
    let hardware;
    let nearHardware;
    let hardwareTimer;
    let hardwareSection;
    let stopHardware;

    function refresh() {
      cancelAnimationFrame(refreshFrame);
      refreshFrame = requestAnimationFrame(() => ScrollTrigger.refresh());
    }

    function entrance(section) {
      const items = section.matches(".work, .volunteering")
        ? [...section.querySelectorAll("[data-reveal]")]
        : [...section.querySelector(".screen-copy").children];
      if (played.has(section) || !items.length) return;

      function reveal() {
        played.add(section);
        gsap.from(items, {
          opacity: reduced ? .65 : .15,
          ...(reduced ? {} : { y: 16 }),
          ease, duration: reduced ? time.fade : time.reveal,
          stagger: reduced ? 0 : time.stagger,
          clearProps: "opacity,transform",
        });
      }

      if (section.id === "about") reveal();
      else return ScrollTrigger.create({
        trigger: section.querySelector(".screen-copy") || section,
        start: "top 88%", once: true, onEnter: () => context.add(reveal),
      });
    }

    function animateOpenClicky(section) {
      if (reduced || !section.matches(".repo-pointer") || played.has(section)) return;
      const compact = section.querySelector(".clicky-compact");
      const panel = section.querySelector(".clicky-open");
      const cursor = section.querySelector(".pointer-sweep");
      return ScrollTrigger.create({
        trigger: section,
        start: "top 64%",
        once: true,
        onEnter: () => context.add(() => {
          gsap.timeline({ defaults: { ease, duration: time.reveal } })
            .fromTo(compact, { opacity: 0, y: -18 }, { opacity: 1, y: -18, duration: time.fade })
            .from(cursor, { xPercent: -14, yPercent: 8, opacity: 0 }, "<")
            .to(compact, { opacity: 0, scale: .96, duration: time.fade }, ">")
            .from(panel, { opacity: 0, scale: .96, y: 14, clearProps: "opacity,transform" }, "<");
        }),
      });
    }

    function observeChapters() {
      if (hardwareSection && !hardwareSection.isConnected) stopHardware();
      const sections = new Set([...document.querySelectorAll("main .chapter, main .work, main .volunteering")]);
      for (const [section, triggers] of watched) {
        if (sections.has(section)) continue;
        triggers.forEach((trigger) => trigger?.kill());
        watched.delete(section);
      }
      for (const section of sections) {
        if (!watched.has(section)) watched.set(section, [animateOpenClicky(section), entrance(section)]);
      }
      refresh();
    }
    const changes = new MutationObserver(() => context.add(observeChapters));
    changes.observe(chapters, { childList: true });
    observeChapters();

    if (!reduced) {
      gsap.to(".hero-art", {
        scale: 1.07, xPercent: -1, yPercent: -2, rotation: -.8, ease: "none",
        scrollTrigger: { trigger: "#about", start: "top top", end: "bottom top", scrub: time.scrub },
      });
      const canvas = document.querySelector(".machine-canvas");
      if (canvas && "WebGL2RenderingContext" in window) {
        const section = canvas.closest(".chapter");
        hardwareSection = section;
        const screen = canvas.closest(".screen");
        const poster = section.querySelector(".machine-media img");
        const openPoster = poster.src;
        const line = gsap.quickSetter(section.querySelector(".machine-progress i"), "scaleX");
        const playhead = { value: 0 };
        const modal = document.querySelector("#device-viewer");
        let stopped = false;

        function draw() {
          if (stopped) return;
          line(playhead.value);
          if (!modal.open && hardware?.render(playhead.value)) {
            canvas.setAttribute("data-ready", "");
          }
        }
        function stop() {
          if (stopped) return;
          stopped = true;
          clearTimeout(hardwareTimer);
          nearHardware?.disconnect();
          revealHardware?.scrollTrigger?.kill();
          revealHardware?.kill();
          hardware?.dispose();
          hardware = undefined;
          line(0);
          canvas.removeAttribute("data-ready");
          section.removeAttribute("data-scrubbing");
          poster.src = openPoster;
          if (!signal.aborted) refresh();
        }
        stopHardware = stop;
        // Reserve the pin before anchor navigation measures later sections.
        section.setAttribute("data-scrubbing", "");
        poster.src = poster.dataset.closedSrc;
        revealHardware = gsap.to(playhead, {
          value: 1, ease: "none", onUpdate: draw,
          scrollTrigger: {
            trigger: section, pin: screen,
            start: () => "top " + document.querySelector(".site-header").offsetHeight,
            end: () => "+=" + Math.round(innerHeight * .75),
            scrub: time.scrub, invalidateOnRefresh: true, onRefresh: draw,
          },
        });
        async function loadHardware() {
          nearHardware.disconnect();
          try {
            const { prepareFlipperReveal } = await import("./flipper-reveal.js");
            if (signal.aborted || stopped) return;
            const model = await prepareFlipperReveal(canvas);
            if (signal.aborted || stopped || !section.isConnected) {
              model.dispose();
              return;
            }
            hardware = model;
            draw();
          } catch {
            stop();
          }
        }
        nearHardware = new IntersectionObserver(([entry]) => {
          clearTimeout(hardwareTimer);
          if (entry.isIntersecting) hardwareTimer = setTimeout(loadHardware, 140);
        }, { rootMargin: "70% 0px" });
        nearHardware.observe(section);
        canvas.addEventListener("webglcontextlost", stop, { signal });
        modal.addEventListener("close", draw, { signal });
        listeners.signal.addEventListener("abort", stop, { once: true });
      }
    }

    document.addEventListener("load", (event) => {
      if (event.target instanceof HTMLImageElement) refresh();
    }, { capture: true, signal });
    addEventListener("resize", refresh, { passive: true, signal });
    const headerSize = new ResizeObserver(refresh);
    headerSize.observe(document.querySelector(".site-header"));

    return () => {
      listeners.abort();
      changes.disconnect();
      headerSize.disconnect();
      cancelAnimationFrame(refreshFrame);
    };
  });

  addEventListener("pagehide", (event) => { if (!event.persisted) media.revert(); });
})();
