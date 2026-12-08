"use client";

import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  getEncoderBrowserTabs,
  showEncoderTab,
  type EncoderBrowserTab,
} from "@/lib/encoderBrowser";

export default function EncoderBrowserPage() {
  const areaRef = useRef<HTMLDivElement>(null);
  const windowTasks = useRef(Promise.resolve());
  const [tabs, setTabs] = useState<EncoderBrowserTab[] | null>(null);
  const [active, setActive] = useState<EncoderBrowserTab | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const loaded = isTauri() ? await getEncoderBrowserTabs() : [];
        if (mounted) {
          setTabs(loaded);
          setActive(loaded[0] ?? null);
        }
      } catch (cause) {
        console.error("Falló la creación de las pestañas de encoders", cause);
        if (mounted) setError(true);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const area = areaRef.current;
    if (!area || !tabs || !active) return;
    let current = true;
    let queued = false;

    const layout = () => {
      if (queued) return;
      queued = true;
      windowTasks.current = windowTasks.current.then(async () => {
        queued = false;
        if (!current) return;
        try {
          await showEncoderTab(tabs, active, area.getBoundingClientRect());
          if (current) setError(false);
        } catch (cause) {
          console.error("Falló la presentación de la pestaña", cause);
          if (current) setError(true);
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
  }, [active, tabs]);

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <header className="bg-card flex flex-wrap items-center gap-2 border-b p-3">
        {tabs?.map((tab) => (
          <Button
            key={tab.number}
            variant={tab === active ? "default" : "outline"}
            aria-pressed={tab === active}
            title={tab.match}
            onClick={() => setActive(tab)}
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
