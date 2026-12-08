"use client";

import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  syncEncoderBrowserTabs,
  showEncoderTab,
  type EncoderBrowserTab,
} from "@/lib/encoderBrowser";
import { useStreamStore } from "@/store/useStreamStore";
import {
  getActiveEncoderNumber,
  getEncoderTabs,
} from "@/utils/encoderBrowserTabs";

export default function EncoderBrowserPage() {
  const areaRef = useRef<HTMLDivElement>(null);
  const windowTasks = useRef(Promise.resolve());
  const openTabs = useRef(new Map<string, EncoderBrowserTab>());
  const visibleTabs = useRef<EncoderBrowserTab[]>([]);
  const [tabs, setTabs] = useState<EncoderBrowserTab[] | null>(null);
  const [activeNumber, setActiveNumber] = useState<string | null>(null);
  const [syncError, setSyncError] = useState(false);
  const [layoutError, setLayoutError] = useState(false);
  const streams = useStreamStore((state) => state.streams);
  const encoderUrls = useStreamStore((state) => state.encoderUrls);
  const desired = useMemo(
    () => getEncoderTabs(streams, encoderUrls),
    [streams, encoderUrls],
  );
  const active = tabs?.find((tab) => tab.number === activeNumber);

  useEffect(() => {
    if (!isTauri()) return;
    const storeKey = useStreamStore.persist.getOptions().name;
    const refresh = (event: StorageEvent) => {
      if (event.key === storeKey || event.key === null) {
        void useStreamStore.persist.rehydrate();
      }
    };
    window.addEventListener("storage", refresh);
    void useStreamStore.persist.rehydrate();
    return () => window.removeEventListener("storage", refresh);
  }, []);

  useEffect(() => {
    let current = true;
    windowTasks.current = windowTasks.current.then(async () => {
      if (!current) return;
      try {
        const result = isTauri()
          ? await syncEncoderBrowserTabs(openTabs.current, desired)
          : { tabs: [], failed: false };
        if (!current) return;
        const previous = visibleTabs.current;
        visibleTabs.current = result.tabs;
        setTabs(result.tabs);
        setSyncError(result.failed);
        setActiveNumber((selected) =>
          getActiveEncoderNumber(selected, previous, result.tabs),
        );
      } catch (cause) {
        console.error("Falló la sincronización de pestañas de encoders", cause);
        if (current) setSyncError(true);
      }
    });
    return () => {
      current = false;
    };
  }, [desired]);

  useEffect(() => {
    const area = areaRef.current;
    if (!area || !active) return;
    let current = true;
    let queued = false;

    const layout = () => {
      if (queued) return;
      queued = true;
      windowTasks.current = windowTasks.current.then(async () => {
        queued = false;
        if (
          !current ||
          openTabs.current.get(active.number)?.view !== active.view
        )
          return;
        try {
          await showEncoderTab(
            [...openTabs.current.values()],
            active,
            area.getBoundingClientRect(),
          );
          if (current) setLayoutError(false);
        } catch (cause) {
          console.error("Falló la presentación de la pestaña", cause);
          if (current) setLayoutError(true);
        }
      });
    };

    const observer = new ResizeObserver(layout);
    observer.observe(area);
    layout();
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [active]);

  const error = syncError || (active && layoutError);

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <header className="bg-card flex flex-wrap items-center gap-2 border-b p-3">
        {tabs?.map((tab) => (
          <Button
            key={tab.number}
            variant={tab === active ? "default" : "outline"}
            aria-pressed={tab === active}
            title={tab.match}
            onClick={() => setActiveNumber(tab.number)}
          >
            Encoder {tab.number}
          </Button>
        ))}
        {error && <span role="alert">No se pudo mostrar el navegador.</span>}
      </header>
      <div ref={areaRef} className="min-h-0 flex-1">
        {!error && !tabs && (
          <p className="p-4" role="status">
            Preparando pestañas…
          </p>
        )}
        {tabs?.length === 0 && (
          <p className="p-4">No hay encoders asignados a los partidos.</p>
        )}
      </div>
    </main>
  );
}
