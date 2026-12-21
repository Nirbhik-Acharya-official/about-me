import {
  ACESFilmicToneMapping, BufferGeometry, DirectionalLight, DoubleSide,
  Float32BufferAttribute, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from "./assets/three-renderer.js";

// Front-surface locations in the same coordinate system as the Flipper One CAD.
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

async function loadGeometry() {
  const response = await fetch(new URL("./assets/flipper-model.json.gz", import.meta.url), {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Flipper geometry unavailable");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const data = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(data).json();
}

function makeClickPlayer() {
  let audio;
  let sound;

  return async () => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ||= new Audio();
    if (audio.state === "suspended") await audio.resume();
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

export async function setupDeviceViewer(dialog) {
  const stage = dialog.querySelector(".device-stage");
  const canvas = stage.querySelector("canvas");
  const marker = stage.querySelector(".device-marker");
  const reset = dialog.querySelector("[data-device-reset]");
  const mute = dialog.querySelector("[data-device-mute]");
  const status = dialog.querySelector(".device-status");
  const playClick = makeClickPlayer();
  let selectedKey;
  let markerTimer;
  let redraw = () => {};
  let renderer;

  function press(key) {
    selectedKey = key;
    const button = dialog.querySelector(`[data-device-key="${key}"]`);
    status.textContent = `${button.getAttribute("aria-label") || button.textContent} clicked`;
    if (mute.getAttribute("aria-pressed") === "false") playClick().catch(() => {});
    clearTimeout(markerTimer);
    redraw();
    markerTimer = setTimeout(() => {
      selectedKey = undefined;
      marker.hidden = true;
    }, 145);
  }

  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-device-key]");
    if (button) press(button.dataset.deviceKey);
  });
  mute.addEventListener("click", () => {
    mute.setAttribute("aria-pressed", String(mute.getAttribute("aria-pressed") !== "true"));
  });

  reset.disabled = true;
  status.textContent = "Loading 3D model…";
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true });
    const geometry = await loadGeometry();
    const scene = new Scene();
    const camera = new PerspectiveCamera(30, 1, .03, 30);
    renderer.setClearColor(0x171717);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    scene.add(new HemisphereLight(0xefefef, 0x676767, 2.2));
    function light(color, intensity, x, y, z) {
      const lamp = new DirectionalLight(color, intensity);
      lamp.position.set(x, y, z);
      scene.add(lamp);
    }
    light(0xffffff, 3.1, -2, 3, 3);
    light(0xf4f4f4, 2.7, 3, 1, -3);
    light(0xf1f1f1, 1.25, -3, -2, -1);

    const shell = new MeshStandardMaterial({ color: 0x696969, roughness: .37, metalness: .23, side: DoubleSide });
    const hardware = new MeshStandardMaterial({ color: 0x929292, roughness: .3, metalness: .5, side: DoubleSide });
    const meshes = geometry.map((part) => {
      const mesh = new BufferGeometry();
      mesh.setAttribute("position", new Float32BufferAttribute(part.attributes.position.array.map(n => n / 100), 3));
      mesh.setIndex(part.index.array);
      if (part.attributes.normal) mesh.setAttribute("normal", new Float32BufferAttribute(part.attributes.normal.array, 3));
      else mesh.computeVertexNormals();
      const object = new Mesh(mesh, part.name === "sma-connector" ? hardware : shell);
      scene.add(object);
      return object;
    });

    const raycaster = new Raycaster();
    const pointer = new Vector2();
    const projected = new Vector3();
    let yaw = .15;
    let pitch = .19;
    let frame = null;
    let drag = null;

    function render() {
      frame = null;
      if (!dialog.open) return;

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
        marker.style.left = `${(projected.x + 1) * 50}%`;
        marker.style.top = `${(1 - projected.y) * 50}%`;
      }
    }

    redraw = () => {
      if (frame === null && dialog.open) frame = requestAnimationFrame(render);
    };

    function rotate(dx, dy) {
      yaw -= dx;
      pitch = Math.max(-1.24, Math.min(1.24, pitch + dy));
      redraw();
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
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
      drag.moved = true;
      canvas.classList.add("is-dragging");
      rotate((event.clientX - drag.x) * .009, (event.clientY - drag.y) * .009);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    canvas.addEventListener("pointerup", (event) => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved) clickModel(event);
      drag = null;
      canvas.classList.remove("is-dragging");
    });
    canvas.addEventListener("lostpointercapture", () => {
      drag = null;
      canvas.classList.remove("is-dragging");
    });
    canvas.addEventListener("keydown", (event) => {
      const directions = { ArrowLeft: [-.16, 0], ArrowRight: [.16, 0], ArrowUp: [0, -.14], ArrowDown: [0, .14] };
      if (!directions[event.key]) return;
      event.preventDefault();
      rotate(...directions[event.key]);
    });
    reset.addEventListener("click", () => {
      yaw = .15;
      pitch = .19;
      redraw();
    });

    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      redraw();
    });
    resize.observe(stage);
    canvas.addEventListener("webglcontextlost", () => {
      stage.removeAttribute("data-ready");
      status.textContent = "The 3D view stopped. The button sounds are still available.";
      reset.disabled = true;
    });

    reset.disabled = false;
    stage.setAttribute("data-ready", "");
    status.textContent = "";
  } catch {
    renderer?.dispose();
    status.textContent = "3D isn’t available here. You can still try the button sounds.";
  }
}
