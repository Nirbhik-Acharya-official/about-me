const deviceDialog = document.querySelector("#device-viewer");
let deviceSetup;
let deviceTrigger;

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-device-open]");
  if (!trigger || deviceDialog.open) return;

  deviceTrigger = trigger;
  deviceDialog.showModal();
  deviceSetup ||= import("./device-viewer.js")
    .then(({ setupDeviceViewer }) => setupDeviceViewer(deviceDialog))
    .catch(() => {
      deviceDialog.querySelector(".device-status").textContent = "The interactive model couldn’t load.";
      deviceSetup = null;
    });
});

deviceDialog.addEventListener("close", () => {
  deviceTrigger?.focus({ preventScroll: true });
});
