import { Webview, getCurrentWebview } from "@tauri-apps/api/webview";
import { invoke } from "@tauri-apps/api/core";
import {
  getCurrentWindow,
  LogicalPosition,
  LogicalSize,
  Window,
} from "@tauri-apps/api/window";
import {
  getEncoderTabChanges,
  type EncoderTab,
} from "@/utils/encoderBrowserTabs";

const BROWSER_WINDOW = "encoder-browser";
const BROWSER_UI = "encoder-browser-ui";
let nextWebviewId = 0;

let browserWindow: Promise<Window> | undefined;

function created<T extends Pick<Window, "once">>(item: T): Promise<T> {
  return new Promise((resolve, reject) => {
    item.once("tauri://created", () => resolve(item)).catch(reject);
    item.once("tauri://error", ({ payload }) => reject(payload)).catch(reject);
  });
}

async function createBrowserWindow() {
  const main = getCurrentWindow();
  const mainView = getCurrentWebview();
  const browser = await created(
    new Window(BROWSER_WINDOW, {
      title: "Navegador de encoders",
      width: 1100,
      height: 720,
      minWidth: 560,
      minHeight: 400,
      visible: false,
      focus: false,
    }),
  );

  try {
    await browser.onCloseRequested(async (event) => {
      event.preventDefault();
      await browser.hide();
      await main.setFocus();
      await mainView.setFocus();
    });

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
    await main.onCloseRequested(() => browser.destroy());
    return browser;
  } catch (error) {
    await browser.destroy().catch(() => undefined);
    throw error;
  }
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

async function createEncoderTab(
  browser: Window,
  tab: EncoderTab,
): Promise<EncoderBrowserTab> {
  const view = await created(
    new Webview(browser, `encoder-page-${nextWebviewId++}`, {
      url: tab.url,
      x: -1000,
      y: 0,
      width: 1,
      height: 1,
      focus: false,
    }),
  );
  try {
    await view.hide();
    return { ...tab, view };
  } catch (error) {
    await view.close().catch(() => undefined);
    throw error;
  }
}

export type EncoderBrowserTab = EncoderTab & { view: Webview };

export function returnToEncoderHome(tab: EncoderBrowserTab) {
  return invoke<void>("navigate_encoder_home", {
    label: tab.view.label,
    url: tab.url,
  });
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

  for (const { number } of changes.close) {
    try {
      await openTabs.get(number)?.view.close();
      openTabs.delete(number);
    } catch (error) {
      failed = true;
      console.error("Falló el cierre de una pestaña de encoder", error);
    }
  }

  await Promise.all(
    changes.open.map(async (tab) => {
      if (openTabs.has(tab.number)) return;
      try {
        openTabs.set(tab.number, await createEncoderTab(browser, tab));
      } catch (error) {
        failed = true;
        console.error("Falló la creación de una pestaña de encoder", error);
      }
    }),
  );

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
