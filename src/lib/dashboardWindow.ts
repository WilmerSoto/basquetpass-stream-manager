import { exit } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";

let initialization: Promise<void> | undefined;

export function initializeDashboardWindow() {
  initialization ??= showDashboardWhenReady().catch((error) => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

async function showDashboardWhenReady() {
  const dashboard = getCurrentWindow();
  const unlisten = await dashboard.onCloseRequested(async (event) => {
    event.preventDefault();
    await exit(0).catch((error) => {
      console.error("Falló el cierre de la aplicación", error);
    });
  });

  try {
    await dashboard.show();
  } catch (error) {
    unlisten();
    throw error;
  }
}
