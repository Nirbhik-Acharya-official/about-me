import { Raycaster, Vector2, Vector3 } from "./assets/three-renderer.js";
import { createFlipperScene } from "./flipper-model.js";

// Front-surface locations in the same coordinate system as the Flipper One CAD.
const home = { yaw: .15, pitch: .19 };
const radiansPerPixel = .009;
const maxPitch = 1.24;
const dragDecay = .87;
const minVelocity = .00012;
const keyLocations = {
  up: [.479, .113, .18],
  down: [.479, -.035, .18],
  left: [.405, .039, .18],
  right: [.553, .039, .18],
  select: [.479, .039, .18],
  "key-1": [-.194, -.170, .18],
  "key-2": [-.087, -.170, .18],
  "key-3": [.019, -.170, .18],
  "key-4": [.125, -.170, .18],
  "key-5": [.231, -.170, .18],
};

function makeClickPlayer(audio) {
  let sound;

  return () => {
    if (!sound) {
      const length = Math.ceil(audio.sampleRate * .045);
      sound = audio.createBuffer(1, length, audio.sampleRate);
      const samples = sound.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        const t = i / audio.sampleRate;
        const noise = 2 * Math.random() - 1;
        samples[i] = (.26 * noise + .11 * Math.sin(2 * Math.PI * 850 * t)) * Math.exp(-145 * t);
      }
    }
    const source = audio.createBufferSource();
    source.buffer = sound;
    source.connect(audio.destination);
    source.start();
  };
}

function hitKey(point) {
  const horizontal = point.x - .479;
  const vertical = point.y - .039;
  const distance = Math.hypot(horizontal, vertical);
  if (distance < .043) return "select";
  if (distance < .122) {
    if (Math.abs(horizontal) > Math.abs(vertical)) return horizontal > 0 ? "right" : "left";
    return vertical > 0 ? "up" : "down";
  }

  if (Math.abs(point.y + .17) > .034) return null;
  return Object.keys(keyLocations).slice(5).find((key) => Math.abs(point.x - keyLocations[key][0]) < .049);
}

export async function setupDeviceViewer(dialog, signal) {
  const stage = dialog.querySelector(".device-stage");
  const canvas = stage.querySelector("canvas");
  const marker = stage.querySelector(".device-marker");
  const reset = dialog.querySelector("[data-device-reset]");
  const mute = dialog.querySelector("[data-device-mute]");
  const status = dialog.querySelector(".device-status");
  const keys = [...dialog.querySelectorAll("[data-device-key]")];
  const Audio = window.AudioContext || window.webkitAudioContext;
  let audio;
  let playClick;
  let muted = true;

  function paintMute() {
    mute.setAttribute("aria-pressed", String(muted || audio?.state !== "running"));
  }

  paintMute();
  mute.disabled = !Audio;
  mute.addEventListener("click", async () => {
    if (!muted) {
      muted = true;
      paintMute();
      return;
    }

    mute.disabled = true;
    try {
      if (!audio) {
        audio = new Audio();
        playClick = makeClickPlayer(audio);
        audio.addEventListener("statechange", paintMute, { signal });
      }
      await audio.resume();
      if (!signal.aborted) muted = audio.state !== "running";
    } catch {
      status.textContent = "Sound couldn’t start on this device.";
    } finally {
      if (!signal.aborted) {
        mute.disabled = false;
        paintMute();
      }
    }
  }, { signal });
  signal.addEventListener("abort", () => {
    muted = true;
    paintMute();
    audio?.close().catch(() => {});
  }, { once: true });
  let selectedKey;
  let markerTimer;
  let pressedButton;
  let redraw = () => {};
  let renderer;

  function press(key) {
    selectedKey = key;
    const button = dialog.querySelector(`[data-device-key="${key}"]`);
    status.textContent = `${button.getAttribute("aria-label") || button.textContent} clicked`;
    if (!muted && audio?.state === "running") playClick();
    clearTimeout(markerTimer);
    pressedButton?.removeAttribute("data-pressed");
    button.setAttribute("data-pressed", "");
    pressedButton = button;
    redraw();
    markerTimer = setTimeout(() => {
      selectedKey = undefined;
      marker.hidden = true;
      button.removeAttribute("data-pressed");
    }, motionTiming.press);
  }

  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-device-key]");
    if (button) press(button.dataset.deviceKey);
  }, { signal });
  signal.addEventListener("abort", () => {
    clearTimeout(markerTimer);
    marker.hidden = true;
    pressedButton?.removeAttribute("data-pressed");
    keys.forEach((key) => { key.disabled = true; });
    mute.disabled = true;
    reset.disabled = true;
  }, { once: true });

  keys.forEach((key) => { key.disabled = false; });
  reset.disabled = true;
  status.textContent = "Loading 3D model…";
  try {
    const model = await createFlipperScene(canvas);
    if (signal.aborted) {
      model.dispose();
      return;
    }
    const { camera, meshes, scene } = model;
    renderer = model.renderer;

    const raycaster = new Raycaster();
    const pointer = new Vector2();
    const projected = new Vector3();
    const rotation = { ...home };
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let velocityX = 0;
    let velocityY = 0;
    let previousTime = 0;
    let resetTween;
    let coasting = false;
    let frame = null;
    let drag = null;

    function render(now) {
      frame = null;
      if (!dialog.open) return;

      if (coasting) {
        const elapsed = Math.min(now - previousTime, 32);
        previousTime = now;
        rotate(velocityX * elapsed, velocityY * elapsed);
        const damping = dragDecay ** (elapsed / 16.67);
        velocityX *= damping;
        velocityY *= damping;
        coasting = Math.hypot(velocityX, velocityY) >= minVelocity;
      }
      const { yaw, pitch } = rotation;
      const distance = 3.35 * Math.max(1, 1.15 / camera.aspect);
      camera.position.set(
        distance * Math.sin(yaw) * Math.cos(pitch),
        distance * Math.sin(pitch),
        distance * Math.cos(yaw) * Math.cos(pitch),
      );
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);

      marker.hidden = !selectedKey || camera.position.z < .25;
      if (!marker.hidden) {
        projected.set(...keyLocations[selectedKey]).project(camera);
        const x = (projected.x + 1) * width / 2;
        const y = (1 - projected.y) * height / 2;
        marker.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      }
      if (coasting) redraw();
    }

    redraw = () => {
      if (frame === null && dialog.open) frame = requestAnimationFrame(render);
    };

    function rotate(dx, dy) {
      rotation.yaw -= dx;
      rotation.pitch = Math.max(-maxPitch, Math.min(maxPitch, rotation.pitch + dy));
    }

    function clickModel(event) {
      if (camera.position.z < .25) return;
      const bounds = canvas.getBoundingClientRect();
      pointer.set(
        2 * (event.clientX - bounds.left) / bounds.width - 1,
        1 - 2 * (event.clientY - bounds.top) / bounds.height,
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(meshes)[0];
      if (!hit || hit.point.z < .1) return;
      const key = hitKey(hit.point);
      if (key) press(key);
    }

    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || drag) return;
      stopMotion();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, moved: false };
      canvas.setPointerCapture(event.pointerId);
    }, { signal });
    canvas.addEventListener("pointermove", (event) => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      drag.moved = true;
      canvas.classList.add("is-dragging");
      const dx = (event.clientX - drag.x) * radiansPerPixel;
      const dy = (event.clientY - drag.y) * radiansPerPixel;
      const elapsed = Math.max(8, event.timeStamp - drag.time);
      velocityX = Math.max(-.01, Math.min(.01, dx / elapsed));
      velocityY = Math.max(-.01, Math.min(.01, dy / elapsed));
      rotate(dx, dy);
      redraw();
      drag.time = event.timeStamp;
      drag.x = event.clientX;
      drag.y = event.clientY;
    }, { signal });
    canvas.addEventListener("pointerup", (event) => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved) clickModel(event);
      else if (!reduced.matches && event.timeStamp - drag.time < 80 && Math.hypot(velocityX, velocityY) > minVelocity) {
        previousTime = performance.now();
        coasting = true;
        redraw();
      }
      endDrag();
    }, { signal });
    function endDrag() {
      drag = null;
      canvas.classList.remove("is-dragging");
    }

    function stopMotion() {
      coasting = false;
      velocityX = velocityY = 0;
      resetTween?.kill();
    }

    canvas.addEventListener("lostpointercapture", endDrag, { signal });
    canvas.addEventListener("pointercancel", endDrag, { signal });
    reduced.addEventListener("change", stopMotion, { signal });
    canvas.addEventListener("keydown", (event) => {
      const directions = { ArrowLeft: [-.16, 0], ArrowRight: [.16, 0], ArrowUp: [0, -.14], ArrowDown: [0, .14] };
      if (!directions[event.key]) return;
      event.preventDefault();
      stopMotion();
      rotate(...directions[event.key]);
      redraw();
    }, { signal });
    reset.addEventListener("click", () => {
      stopMotion();
      if (reduced.matches || !window.gsap) {
        Object.assign(rotation, home);
        redraw();
        return;
      }
      const shortestTurn = Math.atan2(Math.sin(home.yaw - rotation.yaw), Math.cos(home.yaw - rotation.yaw));
      resetTween = gsap.to(rotation, {
        yaw: rotation.yaw + shortestTurn, pitch: home.pitch,
        duration: motionTiming.reset, ease: motionTiming.ease, onUpdate: redraw,
      });
    }, { signal });

    const resize = new ResizeObserver(([entry]) => {
      ({ width, height } = entry.contentRect);
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      redraw();
    });
    resize.observe(stage);

    // Let a swipe orbit in either direction when the dialog has room.
    // On shorter screens the browser keeps vertical pan for dialog content.
    const layout = new ResizeObserver(() => {
      stage.toggleAttribute("data-orbit", dialog.scrollHeight <= dialog.clientHeight + 1);
    });
    layout.observe(dialog);
    layout.observe(dialog.querySelector(".device-actions"));
    canvas.addEventListener("webglcontextlost", () => {
      stage.removeAttribute("data-ready");
      status.textContent = "The 3D view stopped. The button sounds are still available.";
      reset.disabled = true;
    }, { signal });
    signal.addEventListener("abort", () => {
      resize.disconnect();
      layout.disconnect();
      stage.removeAttribute("data-orbit");
      stopMotion();
      endDrag();
      model.dispose();
      if (frame !== null) cancelAnimationFrame(frame);
      stage.removeAttribute("data-ready");
    }, { once: true });

    reset.disabled = false;
    stage.setAttribute("data-ready", "");
    if (status.textContent === "Loading 3D model…") status.textContent = "";
  } catch {
    renderer?.dispose();
    status.textContent = "3D isn’t available here. You can still try the button sounds.";
  }
}
