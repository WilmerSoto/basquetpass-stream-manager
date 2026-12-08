import { Webview, getCurrentWebview } from "@tauri-apps/api/webview";
import {
  getCurrentWindow,
  LogicalPosition,
  LogicalSize,
  Window,
} from "@tauri-apps/api/window";
import { getPrototypeEncoderTabs } from "@/utils/encoderBrowserTabs";
import { useStreamStore } from "@/store/useStreamStore";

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
  const main = getCurrentWindow();
  const browser = await created(
    new Window(BROWSER_WINDOW, {
      title: "Navegador de encoders",
      width: 1100,
      height: 720,
      minWidth: 560,
      minHeight: 400,
      visible: false,
    }),
  );

  try {
    await browser.onCloseRequested(async (event) => {
      event.preventDefault();
      await browser.hide();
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

export async function openEncoderBrowser() {
  browserWindow ??= createBrowserWindow().catch((error) => {
    browserWindow = undefined;
    throw error;
  });
  const browser = await browserWindow;
  await browser.show();
  await browser.setFocus();
}

async function createEncoderTabs() {
  const { streams, encoderUrls } = useStreamStore.getState();
  const tabs = getPrototypeEncoderTabs(streams, encoderUrls);
  const browser = getCurrentWindow();

  return Promise.all(
    tabs.map(async (tab, index) => {
      const view = await created(
        new Webview(browser, `encoder-page-${index}`, {
          url: tab.url,
          x: -1000,
          y: 0,
          width: 1,
          height: 1,
          focus: false,
        }),
      );
      await view.hide();
      return { ...tab, view };
    }),
  );
}

export type EncoderBrowserTab = Awaited<
  ReturnType<typeof createEncoderTabs>
>[number];

let encoderTabs: ReturnType<typeof createEncoderTabs> | undefined;

export function getEncoderBrowserTabs() {
  if (getCurrentWebview().label !== BROWSER_UI) return Promise.resolve([]);
  encoderTabs ??= createEncoderTabs();
  return encoderTabs;
}

export async function showEncoderTab(
  tabs: EncoderBrowserTab[],
  active: EncoderBrowserTab,
  area: Pick<DOMRect, "x" | "y" | "width" | "height">,
) {
  await Promise.all(
    tabs.filter((tab) => tab !== active).map((tab) => tab.view.hide()),
  );
  await active.view.setPosition(new LogicalPosition(area.x, area.y));
  await active.view.setSize(
    new LogicalSize(Math.max(1, area.width), Math.max(1, area.height)),
  );
  await active.view.show();
}
