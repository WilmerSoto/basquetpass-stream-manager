import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

const exec = promisify(execFile);
const executable = process.env.BP_SHUTDOWN_EXE;

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((done) => server.close(done));
  return port;
}

async function webViewTarget(port, app, match) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && app.exitCode === null) {
    const pages = await fetch(`http://127.0.0.1:${port}/json/list`, {
      signal: AbortSignal.timeout(1000),
    })
      .then((response) => response.json())
      .catch(() => []);
    const target = pages.find(match);
    if (target?.webSocketDebuggerUrl) return target;
    await delay(100);
  }
  assert.fail("The test app did not open the expected WebView");
}

const mainTarget = (port, app) =>
  webViewTarget(port, app, ({ url }) => url === "http://tauri.localhost/");

async function waitFor(check, description) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(50);
  }
  assert.fail(description);
}

async function withWebView(address, action) {
  const socket = new WebSocket(address);
  try {
    await once(socket, "open", { signal: AbortSignal.timeout(3000) });
    let id = 0;
    await action(async (expression) => {
      const requestId = ++id;
      const signal = AbortSignal.timeout(5000);
      const response = (async () => {
        while (true) {
          const [message] = await once(socket, "message", { signal });
          const result = JSON.parse(message.data);
          if (result.id === requestId) return result;
        }
      })();
      socket.send(
        JSON.stringify({
          id: requestId,
          method: "Runtime.evaluate",
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      );
      const result = await response;
      assert.equal(result.error, undefined);
      assert.equal(
        result.result.exceptionDetails,
        undefined,
        JSON.stringify(result.result.exceptionDetails),
      );
      return result.result.result.value;
    });
  } finally {
    socket.close();
  }
}

test(
  "closing the dashboard exits with the browser window still preparing",
  {
    skip: process.platform !== "win32" || !executable,
    timeout: 45000,
  },
  async () => {
    const port = await freePort();
    const tempRoot = await realpath(tmpdir());
    const profile = await mkdtemp(join(tempRoot, "bp-shutdown-test-"));
    const app = spawn(resolve(executable), [], {
      stdio: "ignore",
      windowsHide: true,
      env: {
        ...process.env,
        WEBVIEW2_USER_DATA_FOLDER: profile,
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-address=127.0.0.1 --remote-debugging-port=${port}`,
      },
    });
    const exit = once(app, "exit");
    void exit.catch(() => undefined);

    try {
      const main = await mainTarget(port, app);
      await withWebView(main.webSocketDebuggerUrl, async (evaluate) => {
        const deadline = Date.now() + 5000;
        while (
          !(await evaluate("Boolean(window.__TAURI_INTERNALS__?.invoke)"))
        ) {
          assert.ok(Date.now() < deadline, "Tauri IPC did not initialize");
          await delay(50);
        }
        // Stop at the native state seen during preload: the hidden window exists,
        // and its UI and JavaScript close handlers have not been installed.
        assert.equal(
          await evaluate(`(async () => {
        const invoke = window.__TAURI_INTERNALS__.invoke;
        await invoke('plugin:window|create', { options: {
          label: 'encoder-browser', title: 'Navegador de encoders', visible: false, focus: false
        } });
        return await invoke('plugin:window|is_visible', { label: 'encoder-browser' });
      })()`),
          false,
        );
      });

      assert.ok(Number.isSafeInteger(app.pid));
      await exec(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `
      $testApp = Get-Process -Id ${app.pid} -ErrorAction Stop
      if ($testApp.MainWindowTitle -ne 'BP Stream Manager' -or -not $testApp.CloseMainWindow()) { exit 1 }
    `,
        ],
        { timeout: 5000, windowsHide: true },
      );

      const code = await Promise.race([
        exit.then(([status]) => status),
        delay(6000, "still running", { ref: false }),
      ]);
      assert.equal(
        code,
        0,
        "The process stayed alive after closing the dashboard",
      );
    } finally {
      if (app.exitCode === null && app.signalCode === null) app.kill();
      await exit.catch(() => undefined);
      assert.equal(dirname(profile), tempRoot);
      assert.match(basename(profile), /^bp-shutdown-test-/);
      await rm(profile, { recursive: true, force: true, maxRetries: 5 });
    }
  },
);

test(
  "returning home recreates only the active encoder and can retry after creation fails",
  { skip: process.platform !== "win32" || !executable, timeout: 60000 },
  async (t) => {
    const fixture = createHttpServer((_request, response) => {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end("<title>Encoder fixture</title>");
    }).listen(0, "127.0.0.1");
    await once(fixture, "listening");
    t.after(() => new Promise((done) => fixture.close(done)));
    const origin = `http://127.0.0.1:${fixture.address().port}`;
    let port = await freePort();
    const tempRoot = await realpath(tmpdir());
    const profile = await mkdtemp(join(tempRoot, "bp-home-test-"));
    function startApp() {
      const app = spawn(resolve(executable), [], {
        stdio: "ignore",
        windowsHide: true,
        env: {
          ...process.env,
          WEBVIEW2_USER_DATA_FOLDER: profile,
          WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-address=127.0.0.1 --remote-debugging-port=${port}`,
        },
      });
      const exited = once(app, "exit");
      void exited.catch(() => undefined);
      return { app, exited };
    }
    let { app, exited } = startApp();
    t.after(async () => {
      if (app.exitCode === null && app.signalCode === null) app.kill();
      await exited.catch(() => undefined);
      assert.equal(dirname(profile), tempRoot);
      assert.match(basename(profile), /^bp-home-test-/);
      await rm(profile, { recursive: true, force: true, maxRetries: 5 });
    });

    const target = (path) =>
      webViewTarget(port, app, ({ url }) => url === origin + path);
    const main = await mainTarget(port, app);
    await withWebView(main.webSocketDebuggerUrl, async (evaluate) => {
      const streams = [
        {
          id: "a",
          title: "Partido de prueba",
          startTime: "18:00",
          encoderNumbers: ["7", "8"],
        },
      ];
      const encoderUrls = { 7: `${origin}/7`, 8: `${origin}/8` };
      const state = JSON.stringify({
        version: 1,
        state: { streams, encoderUrls },
      });
      const button = `Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Navegador')`;
      await waitFor(
        () => evaluate(`Boolean(${button})`),
        "The dashboard did not hydrate",
      );
      await evaluate(
        `localStorage.setItem('basquetpass-streams-v1', ${JSON.stringify(state)})`,
      );
      await evaluate(`(${button}).click()`);
    });
    const first = await target("/7");
    const second = await target("/8");
    await withWebView(first.webSocketDebuggerUrl, (evaluate) =>
      evaluate(
        `document.cookie = 'encoder_test=loggedin; Path=/; Max-Age=3600'; location.assign('/settings')`,
      ),
    );
    assert.equal((await target("/settings")).id, first.id);

    const ui = await webViewTarget(port, app, ({ url }) =>
      url.startsWith("http://tauri.localhost/encoder-browser"),
    );
    await withWebView(ui.webSocketDebuggerUrl, async (evaluate) => {
      const button = (name) =>
        `Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === ${JSON.stringify(name)})`;
      const home = button("Volver al enlace original");
      await waitFor(
        () =>
          evaluate(
            `(${button("Encoder 7")})?.getAttribute('aria-pressed') === 'true'`,
          ),
        "Encoder 7 was not active",
      );
      await evaluate(`(() => {
        const createUrl = window.__TAURI_INTERNALS__.convertFileSrc('plugin:webview|create_webview', 'ipc');
        const originalFetch = window.fetch;
        window.fetch = function (resource, ...options) {
          if (resource === createUrl) {
            window.fetch = originalFetch;
            return Promise.resolve(new Response('Synthetic creation failure', {
              status: 500,
              headers: { 'Content-Type': 'text/plain' },
            }));
          }
          return originalFetch.call(this, resource, ...options);
        };
        (${home}).click();
      })()`);
      const retry = button("Reintentar volver al enlace original");
      await waitFor(
        () => evaluate(`Boolean(${retry})`),
        "The failed creation did not offer a retry",
      );
      await evaluate(`(${retry}).click()`);
    });

    const replacement = await target("/7");
    assert.notEqual(replacement.id, first.id);
    assert.equal((await target("/8")).id, second.id);
    await withWebView(replacement.webSocketDebuggerUrl, async (evaluate) => {
      assert.match(await evaluate("document.cookie"), /encoder_test=loggedin/);
    });

    // Simulate the dashboard disappearing without its JavaScript close handler.
    await withWebView(ui.webSocketDebuggerUrl, (evaluate) =>
      evaluate(
        `void window.__TAURI_INTERNALS__.invoke('plugin:window|destroy', { label: 'main' })`,
      ),
    );
    const code = await Promise.race([
      exited.then(([status]) => status),
      delay(6000, "still running", { ref: false }),
    ]);
    assert.equal(
      code,
      0,
      "The browser stayed alive after the dashboard was destroyed",
    );

    port = await freePort();
    ({ app, exited } = startApp());
    const restored = await target("/7");
    await withWebView(restored.webSocketDebuggerUrl, async (evaluate) => {
      assert.match(await evaluate("document.cookie"), /encoder_test=loggedin/);
    });
  },
);
