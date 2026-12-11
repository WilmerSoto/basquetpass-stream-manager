import { Webview, getCurrentWebview } from "@tauri-apps/api/webview";
import { invoke } from "@tauri-apps/api/core";
import { TauriEvent } from "@tauri-apps/api/event";
import {
  getCurrentWindow,
  LogicalPosition,
  LogicalSize,
  Window,
} from "@tauri-apps/api/window";
import { initializeDashboardWindow } from "@/lib/dashboardWindow";
import {
  getEncoderTabChanges,
  getEncoderViewLabel,
  type EncoderTab,
} from "@/utils/encoderBrowserTabs";

const BROWSER_WINDOW = "encoder-browser";
const BROWSER_UI = "encoder-browser-ui";

let browserWindow: Promise<Window> | undefined;

function created<T extends Pick<Window, "once">>(item: T): Promise<T> {
  return new Promise((resolve, reject) => {
    item.once("tauri://created", () => resolve(item)).catch(reject);
    item.once("tauri://error", ({ payload }) => reject(payload)).catch(reject);
  });
}

async function createBrowserWindow() {
  await initializeDashboardWindow();
  const dashboard = getCurrentWindow();
  const existing = await Window.getByLabel(BROWSER_WINDOW);
  const browser =
    existing ??
    (await created(
      new Window(BROWSER_WINDOW, {
        title: "Navegador de encoders",
        width: 1100,
        height: 720,
        minWidth: 560,
        minHeight: 400,
        visible: false,
        focus: false,
      }),
    ));

  let unlisten: (() => void) | undefined;
  try {
    unlisten = await browser.onCloseRequested(async (event) => {
      event.preventDefault();
      try {
        await browser.hide();
        await dashboard.setFocus();
      } catch (error) {
        console.error("Falló el cierre de la ventana de encoders", error);
      }
    });
    await browser.once(TauriEvent.WINDOW_DESTROYED, () => {
      browserWindow = undefined;
    });
    if (await Webview.getByLabel(BROWSER_UI)) return browser;

    const size = (await browser.innerSize()).toLogical(
      await browser.scaleFactor(),
    );
    const ui = await created(
      new Webview(browser, BROWSER_UI, {
        url:
          process.env.NODE_ENV === "development"
            ? "/encoder-browser"
            : "encoder-browser.html",
        x: 0,
        y: 0,
        width: size.width,
        height: size.height,
        focus: false,
      }),
    );
    await ui.setAutoResize(true);
    return browser;
  } catch (error) {
    unlisten?.();
    if (!existing) await browser.destroy().catch(() => undefined);
    throw error;
  }
}

export async function restoreEncoderBrowserCloseHandler() {
  if (await Window.getByLabel(BROWSER_WINDOW)) await prepareEncoderBrowser();
}

export async function closeBrowserWhenDashboardIsDestroyed() {
  if (getCurrentWebview().label !== BROWSER_UI) return;
  const browser = getCurrentWindow();
  const dashboard = await Window.getByLabel("main");
  const closeBrowser = () => {
    void browser.destroy().catch((error) => {
      console.error("Falló el cierre de la ventana de encoders", error);
    });
  };

  if (!dashboard) {
    closeBrowser();
    return;
  }
  const unlisten = await dashboard.once(
    TauriEvent.WINDOW_DESTROYED,
    closeBrowser,
  );
  if (!(await Window.getByLabel("main"))) closeBrowser();
  return unlisten;
}

export function prepareEncoderBrowser() {
  browserWindow ??= createBrowserWindow().catch((error) => {
    browserWindow = undefined;
    throw error;
  });
  return browserWindow;
}

export async function openEncoderBrowser() {
  const browser = await prepareEncoderBrowser();
  await browser.show();
  await browser.setFocus();
}

async function getBrowserPages() {
  const candidates = (await Webview.getAll()).filter((view) =>
    view.label.startsWith("encoder-page-"),
  );
  if (candidates.every((view) => typeof view.window.label === "string")) {
    return candidates.filter((view) => view.window.label === BROWSER_WINDOW);
  }

  // Tauri 2.11 returns window_label, while its JS wrapper reads windowLabel.
  const refs = await invoke<
    { label: string; window_label?: string; windowLabel?: string }[]
  >("plugin:webview|get_all_webviews");
  const labels = new Set(
    refs
      .filter((ref) => (ref.window_label ?? ref.windowLabel) === BROWSER_WINDOW)
      .map(({ label }) => label),
  );
  return candidates.filter((view) => labels.has(view.label));
}

async function createEncoderTab(
  browser: Window,
  tab: EncoderTab,
  existingViews: Webview[],
): Promise<EncoderBrowserTab> {
  const label = await getEncoderViewLabel(tab);
  const existing = existingViews.find((view) => view.label === label);
  if (existing) return { ...tab, view: existing };
  const view = await created(
    new Webview(browser, label, {
      url: tab.url,
      x: -1000,
      y: 0,
      width: 1,
      height: 1,
      focus: false,
    }),
  ).catch(async (error) => {
    // The previous UI may have submitted the same native creation before reloading.
    const existing = (await getBrowserPages()).find(
      (view) => view.label === label,
    );
    if (!existing) throw error;
    return existing;
  });
  try {
    await view.hide();
    return { ...tab, view };
  } catch (error) {
    await view.close().catch(() => undefined);
    throw error;
  }
}

export type EncoderBrowserTab = EncoderTab & { view: Webview };

export async function returnToEncoderHome(
  openTabs: Map<string, EncoderBrowserTab>,
  tab: EncoderBrowserTab,
) {
  const current = openTabs.get(tab.number);
  if (current && current.view !== tab.view) return;
  if (current) {
    await current.view.close();
    openTabs.delete(tab.number);
  }

  const replacement = await createEncoderTab(getCurrentWindow(), tab, []);
  openTabs.set(tab.number, replacement);
  return replacement;
}

export async function syncEncoderBrowserTabs(
  openTabs: Map<string, EncoderBrowserTab>,
  desired: EncoderTab[],
) {
  if (getCurrentWebview().label !== BROWSER_UI)
    return { tabs: [], failed: false };
  const browser = getCurrentWindow();
  const changes = getEncoderTabChanges([...openTabs.values()], desired);
  let failed = false;
  const existingViews =
    openTabs.size === 0 || changes.open.length ? await getBrowserPages() : [];

  // On reload the React registry is empty, but the native children still exist.
  if (openTabs.size === 0) {
    const desiredLabels = new Set(
      await Promise.all(desired.map(getEncoderViewLabel)),
    );
    const orphaned = existingViews.filter(
      (view) => !desiredLabels.has(view.label),
    );
    await Promise.all(
      orphaned.map(async (view) => {
        try {
          await view.close();
        } catch (error) {
          failed = true;
          console.error("Falló el cierre de una pestaña de encoder", error);
        }
      }),
    );
  }

  for (const { number } of changes.close) {
    try {
      await openTabs.get(number)?.view.close();
      openTabs.delete(number);
    } catch (error) {
      failed = true;
      console.error("Falló el cierre de una pestaña de encoder", error);
    }
  }

  // Wait for each native WebView2 creation before requesting the next one.
  for (const tab of changes.open) {
    if (openTabs.has(tab.number)) continue;
    try {
      openTabs.set(
        tab.number,
        await createEncoderTab(browser, tab, existingViews),
      );
    } catch (error) {
      failed = true;
      console.error("Falló la creación de una pestaña de encoder", error);
    }
  }

  const tabs = desired.flatMap((tab) => {
    const open = openTabs.get(tab.number);
    if (open?.url !== tab.url) return [];
    const updated = { ...tab, view: open.view };
    openTabs.set(tab.number, updated);
    return [updated];
  });

  return { tabs, failed };
}

export async function showEncoderTab(
  tabs: EncoderBrowserTab[],
  active: EncoderBrowserTab,
  area: Pick<DOMRect, "x" | "y" | "width" | "height">,
) {
  await Promise.all(
    tabs
      .filter((tab) => tab.view !== active.view)
      .map((tab) => tab.view.hide()),
  );
  await active.view.setPosition(new LogicalPosition(area.x, area.y));
  await active.view.setSize(
    new LogicalSize(Math.max(1, area.width), Math.max(1, area.height)),
  );
  await active.view.show();
}
