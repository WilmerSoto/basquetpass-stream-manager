"use client";

import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  openEncoderBrowser,
  prepareEncoderBrowser,
} from "@/lib/encoderBrowser";
import { useStreamStore } from "@/store/useStreamStore";
import { getEncoderTabs } from "@/utils/encoderBrowserTabs";

const subscribe = () => () => undefined;
const isWindowsDesktop = () =>
  isTauri() && navigator.userAgent.includes("Windows");

export default function EncoderBrowserButton() {
  const desktop = useSyncExternalStore(
    subscribe,
    isWindowsDesktop,
    () => false,
  );
  const streams = useStreamStore((state) => state.streams);
  const urls = useStreamStore((state) => state.encoderUrls);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);

  const hasEncoders = getEncoderTabs(streams, urls).length > 0;

  useEffect(() => {
    if (desktop && hasEncoders) {
      void prepareEncoderBrowser().catch((error) => {
        console.error("Falló la preparación del navegador de encoders", error);
      });
    }
  }, [desktop, hasEncoders]);

  if (!desktop) return null;

  const open = async () => {
    setOpening(true);
    setFailed(false);
    try {
      await openEncoderBrowser();
    } catch (error) {
      console.error("Falló la apertura del navegador de encoders", error);
      setFailed(true);
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {failed && <span role="alert">No se pudo abrir el navegador.</span>}
      <Button variant="outline" disabled={opening} onClick={() => void open()}>
        <Globe data-icon="inline-start" />
        {opening ? "Abriendo…" : "Navegador"}
      </Button>
    </div>
  );
}
