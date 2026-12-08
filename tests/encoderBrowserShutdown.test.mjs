import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, realpath, rm } from "node:fs/promises";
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

async function mainTarget(port, app) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && app.exitCode === null) {
    const pages = await fetch(`http://127.0.0.1:${port}/json/list`, {
      signal: AbortSignal.timeout(1000),
    })
      .then((response) => response.json())
      .catch(() => []);
    const main = pages.find(({ url }) => url === "http://tauri.localhost/");
    if (main?.webSocketDebuggerUrl) return main.webSocketDebuggerUrl;
    await delay(100);
  }
  assert.fail("The test app did not open its main WebView");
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
      await withWebView(await mainTarget(port, app), async (evaluate) => {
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
