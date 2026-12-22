import {
  ACESFilmicToneMapping, BufferGeometry, DirectionalLight, DoubleSide,
  Float32BufferAttribute, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Scene, WebGLRenderer,
} from "./assets/three-renderer.js";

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

let geometryPromise;

function getGeometry() {
  geometryPromise ||= loadGeometry().catch((error) => {
    geometryPromise = undefined;
    throw error;
  });
  return geometryPromise;
}

export async function createFlipperScene(canvas) {
  const geometry = await getGeometry();
  const renderer = new WebGLRenderer({ canvas, antialias: true });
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
    object.name = part.name;
    scene.add(object);
    return object;
  });

  function dispose() {
    meshes.forEach((mesh) => mesh.geometry.dispose());
    shell.dispose();
    hardware.dispose();
    renderer.dispose();
  }

  return { renderer, scene, camera, meshes, dispose };
}
