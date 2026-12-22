import { createFlipperScene } from "./flipper-model.js";

const cues = [
  { at: 0, angle: 19, height: 1.35, distance: 4.1, open: 0 },
  { at: .22, angle: 43, height: 1.22, distance: 3.45, open: 0 },
  { at: .43, angle: 148, height: 1.62, distance: 4.25, open: .18 },
  { at: .62, angle: 188, height: 1.8, distance: 4.8, open: 1 },
  { at: .77, angle: 213, height: 1.7, distance: 4.72, open: 1 },
  { at: 1, angle: 379, height: 1.35, distance: 4.1, open: 0 },
];

const movements = {
  "back-plate": { offset: [-.74, -.10, -.85], tilt: -.20, delay: .12 },
  "antenna-rail": { offset: [.30, .58, -.36], tilt: .13, delay: 0 },
  "sma-connector": { offset: [.30, .58, -.36], tilt: .13, delay: 0 },
  "screw-M2.5": { offset: [-.38, -.22, -.39], tilt: 0, delay: .06 },
};

function smooth(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export async function prepareFlipperReveal(canvas) {
  const { camera, renderer, scene, meshes, dispose } = await createFlipperScene(canvas);
  const movingParts = meshes.filter((mesh) => Object.hasOwn(movements, mesh.name));

  let lastProgress;

  function render(progress) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const pixelRatio = renderer.getPixelRatio();
    if (!width || !height) return false;
    const resized = canvas.width !== Math.floor(width * pixelRatio) || canvas.height !== Math.floor(height * pixelRatio);
    if (!resized && progress === lastProgress) return true;
    lastProgress = progress;
    if (resized) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }

    const next = cues.findIndex((cue) => cue.at >= progress && cue.at > 0);
    const from = cues[next - 1];
    const to = cues[next];
    const t = smooth((progress - from.at) / (to.at - from.at));
    const blend = (field) => from[field] + (to[field] - from[field]) * t;
    const angle = blend("angle") * Math.PI / 180;
    const open = blend("open");
    const visibleWidth = Math.max(1, document.documentElement.clientWidth - 36);
    const framing = 1 + open * Math.max(0, width / visibleWidth - 1);
    const distance = blend("distance") * Math.max(1, 1 / camera.aspect) * framing;

    camera.position.set(distance * Math.sin(angle), blend("height"), distance * Math.cos(angle));
    camera.lookAt(.03 * open, .06 * open, -.13 * open);
    for (const mesh of movingParts) {
      const { offset, tilt, delay } = movements[mesh.name];
      const reveal = smooth((open - delay) / (1 - delay));
      mesh.position.set(...offset).multiplyScalar(reveal);
      mesh.rotation.x = tilt * reveal;
    }
    renderer.render(scene, camera);
    return true;
  }

  return { render, dispose };
}
