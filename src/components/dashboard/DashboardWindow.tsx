"use client";

import { isTauri } from "@tauri-apps/api/core";
import { useEffect } from "react";
import { initializeDashboardWindow } from "@/lib/dashboardWindow";
import { restoreEncoderBrowserCloseHandler } from "@/lib/encoderBrowser";

export default function DashboardWindow() {
  useEffect(() => {
    if (!isTauri()) return;

    void initializeDashboardWindow()
      .then(restoreEncoderBrowserCloseHandler)
      .catch((error) => console.error("Falló el inicio del dashboard", error));
  }, []);

  return null;
}
