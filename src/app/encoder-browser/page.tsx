"use client";

import { isTauri } from "@tauri-apps/api/core";
import { Home } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  closeBrowserWhenDashboardIsDestroyed,
  syncEncoderBrowserTabs,
  showEncoderTab,
  returnToEncoderHome,
  type EncoderBrowserTab,
} from "@/lib/encoderBrowser";
import { useStreamStore } from "@/store/useStreamStore";
import {
  getActiveEncoderNumber,
  getEncoderTabs,
  groupEncoderTabs,
} from "@/utils/encoderBrowserTabs";

const ACTIVE_ENCODER_KEY = "encoder-browser-active-number";

export default function EncoderBrowserPage() {
  const areaRef = useRef<HTMLDivElement>(null);
  const windowTasks = useRef(Promise.resolve());
  const openTabs = useRef(new Map<string, EncoderBrowserTab>());
  const visibleTabs = useRef<EncoderBrowserTab[]>([]);
  const [tabs, setTabs] = useState<EncoderBrowserTab[] | null>(null);
  const [activeNumber, setActiveNumber] = useState<string | null>(null);
  const [syncError, setSyncError] = useState(false);
  const [layoutError, setLayoutError] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [goingHome, setGoingHome] = useState(false);
  const streams = useStreamStore((state) => state.streams);
  const encoderUrls = useStreamStore((state) => state.encoderUrls);
  const active = tabs?.find((tab) => tab.number === activeNumber);

  useEffect(() => {
    if (!isTauri()) return;
    const listener = closeBrowserWhenDashboardIsDestroyed();
    void listener.catch((error) =>
      console.error("Falló el monitoreo de la ventana principal", error),
    );
    return () => {
      void listener.then((unlisten) => unlisten?.()).catch(() => undefined);
    };
  }, []);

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
        // The first render of a static export can still have the empty SSR snapshot.
        const latest = useStreamStore.getState();
        const result = isTauri()
          ? await syncEncoderBrowserTabs(
              openTabs.current,
              getEncoderTabs(latest.streams, latest.encoderUrls),
            )
          : { tabs: [], failed: false };
        if (!current) return;
        const previous = visibleTabs.current;
        visibleTabs.current = result.tabs;
        setTabs(result.tabs);
        setSyncError(result.failed);
        const saved = sessionStorage.getItem(ACTIVE_ENCODER_KEY);
        setActiveNumber((selected) =>
          getActiveEncoderNumber(selected ?? saved, previous, result.tabs),
        );
      } catch (cause) {
        console.error("Falló la sincronización de pestañas de encoders", cause);
        if (current) setSyncError(true);
      }
    });
    return () => {
      current = false;
    };
  }, [streams, encoderUrls]);

  useEffect(() => {
    if (!tabs) return;
    if (activeNumber !== null)
      sessionStorage.setItem(ACTIVE_ENCODER_KEY, activeNumber);
    else sessionStorage.removeItem(ACTIVE_ENCODER_KEY);
  }, [activeNumber, tabs]);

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
  const groups = tabs ? groupEncoderTabs(tabs) : [];

  const goHome = () => {
    if (!active || goingHome) return;
    setGoingHome(true);
    setHomeError(null);
    windowTasks.current = windowTasks.current.then(async () => {
      try {
        if (!visibleTabs.current.includes(active)) return;
        const replacement = await returnToEncoderHome(openTabs.current, active);
        if (!replacement) return;
        const next = visibleTabs.current.map((tab) =>
          tab === active ? replacement : tab,
        );
        visibleTabs.current = next;
        setTabs(next);
      } catch (cause) {
        console.error("Falló el regreso al enlace del encoder", cause);
        setHomeError(active.number);
      } finally {
        setGoingHome(false);
      }
    });
  };

  return (
    <main className="flex h-dvh overflow-hidden">
      <aside className="bg-card flex w-48 shrink-0 flex-col border-r p-3">
        <Button
          variant="outline"
          size="sm"
          className="h-auto min-h-8 w-full justify-start py-1.5 text-left text-xs whitespace-normal"
          disabled={!active || goingHome}
          onClick={goHome}
        >
          <Home data-icon="inline-start" />
          {homeError !== null && homeError === activeNumber
            ? "Reintentar volver al enlace original"
            : "Volver al enlace original"}
        </Button>
        {(error || (homeError !== null && homeError === activeNumber)) && (
          <p role="alert" className="text-destructive mt-2 text-sm">
            {error
              ? "No se pudieron mostrar todas las pestañas."
              : "No se pudo volver al enlace original."}
          </p>
        )}
        {groups.length > 0 && (
          <nav
            aria-label="Encoders por partido"
            className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto"
          >
            {groups.map((group) => (
              <section
                key={group.id}
                aria-label={group.title}
                className="space-y-1"
              >
                <h2
                  className="text-muted-foreground truncate border-b px-2 py-1.5 text-sm font-semibold"
                  title={group.title}
                >
                  {group.title}
                </h2>
                {group.tabs.map((tab) => (
                  <Button
                    key={tab.number}
                    variant={tab === active ? "default" : "ghost"}
                    aria-pressed={tab === active}
                    className="w-full justify-start"
                    onClick={() => setActiveNumber(tab.number)}
                  >
                    Encoder {tab.number}
                  </Button>
                ))}
              </section>
            ))}
          </nav>
        )}
      </aside>
      <div
        ref={areaRef}
        data-slot="encoder-page-area"
        className="min-w-0 flex-1"
      >
        {!error && !tabs && (
          <p className="p-4" role="status">
            Preparando pestañas…
          </p>
        )}
        {!error && tabs?.length === 0 && (
          <p className="p-4">No hay encoders asignados a los partidos.</p>
        )}
      </div>
    </main>
  );
}
