const deviceDialog = document.querySelector("#device-viewer");

mountDialog(deviceDialog, "[data-device-open]", async (_trigger, signal) => {
  const status = deviceDialog.querySelector(".device-status");
  status.textContent = "Loading 3D model…";
  try {
    const { setupDeviceViewer } = await import("./device-viewer.js");
    if (!signal.aborted) await setupDeviceViewer(deviceDialog, signal);
  } catch {
    if (!signal.aborted) status.textContent = "The interactive model couldn’t load.";
  }
});
