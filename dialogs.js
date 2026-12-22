const motionTiming = Object.freeze({
  ease: "power3.out",
  cssEase: "cubic-bezier(.23, 1, .32, 1)",
  reveal: .72,
  stagger: .06,
  scrub: .38,
  fade: .2,
  dialog: 230,
  exit: 160,
  press: 145,
  reset: .48,
});

function mountDialog(dialog, selector, onOpen) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let session;

  function play(entering, from) {
    const shown = { opacity: 1, transform: "none" };
    const hidden = { opacity: 0, transform: reduced.matches ? "none" : "translateY(8px) scale(.99)" };
    return dialog.animate([from || (entering ? hidden : shown), entering ? shown : hidden], {
      duration: reduced.matches ? 100 : entering ? motionTiming.dialog : motionTiming.exit,
      easing: motionTiming.cssEase,
      fill: "both",
    });
  }

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest(selector);
    if (!trigger || dialog.open || document.querySelector("dialog[open]")) return;
    const controller = new AbortController();
    const { signal } = controller;
    dialog.showModal();
    const opening = play(true);
    session = { controller, trigger, animation: opening };
    opening.finished.then(() => opening.cancel(), () => {});

    function close(event) {
      event.preventDefault();
      if (session.closing) return;
      session.closing = true;
      const { opacity, transform } = getComputedStyle(dialog);
      session.animation.cancel();
      const closing = play(false, { opacity, transform });
      session.animation = closing;
      closing.finished.then(() => dialog.close(), () => {});
    }

    dialog.addEventListener("cancel", close, { signal });
    dialog.addEventListener("submit", close, { signal });
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const controls = [...dialog.querySelectorAll("a[href], button, [tabindex='0']")]
        .filter((control) => !control.disabled && control.checkVisibility({ visibilityProperty: true }));
      if (!controls.length) return;
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }, { signal });

    onOpen(trigger, signal);
  });

  dialog.addEventListener("close", () => {
    if (!session) return;
    session.animation.cancel();
    session.controller.abort();
    session.trigger.focus({ preventScroll: true });
    session = undefined;
  });

  addEventListener("pagehide", (event) => {
    if (!event.persisted && dialog.open) dialog.close();
  });
}
