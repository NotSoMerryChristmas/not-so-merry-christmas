import { setTimeout as pause } from 'node:timers/promises';
import { warn } from 'node:console';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import { expect, test } from 'vitest';

const browser = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find(existsSync);
test.skipIf(!browser)(
  'mounted React StrictMode audio survives replay and delayed old cleanup',
  async () => {
    const server = await createServer({
      root: fileURLToPath(new URL('../packages/client/', import.meta.url)),
      logLevel: 'silent',
      server: { host: '127.0.0.1', port: 0 },
      plugins: [
        {
          name: 'audio-test-page',
          configureServer(vite) {
            vite.middlewares.use((req, res, next) => {
              if (req.url !== '/__audio_test') return next();
              res.setHeader('content-type', 'text/html');
              res.end(
                '<html><body><script type="module" src="/src/audio/strictmode.fixture.tsx"></script></body></html>',
              );
            });
          },
        },
      ],
    });
    const profile = mkdtempSync(join(tmpdir(), 'nsmc-audio-strict-'));
    let process, ws, shutdown;
    try {
      await server.listen();
      const port = server.httpServer.address().port;
      process = spawn(
        browser,
        [
          '--headless',
          '--disable-gpu',
          '--no-first-run',
          '--remote-debugging-port=0',
          `--user-data-dir=${profile}`,
          'about:blank',
        ],
        { stdio: 'ignore', windowsHide: true },
      );
      const deadline = Date.now() + 20000;
      const activePort = join(profile, 'DevToolsActivePort');
      while (!existsSync(activePort) && Date.now() < deadline) await pause(50);
      const debugPort = readFileSync(activePort, 'utf8').split('\n')[0];
      const target = await (
        await globalThis.fetch(
          `http://127.0.0.1:${debugPort}/json/new?http://127.0.0.1:${port}/__audio_test`,
          { method: 'PUT' },
        )
      ).json();
      ws = new globalThis.WebSocket(target.webSocketDebuggerUrl);
      await new Promise((resolve) =>
        ws.addEventListener('open', resolve, { once: true }),
      );
      let counter = 0;
      const pending = new Map();
      ws.addEventListener('message', (event) => {
        const message = JSON.parse(event.data);
        if (message.id) {
          pending.get(message.id)?.(message);
          pending.delete(message.id);
        }
      });
      shutdown = () =>
        new Promise((resolve) => {
          const id = ++counter;
          pending.set(id, resolve);
          ws.send(JSON.stringify({ id, method: 'Browser.close' }));
        });
      const evaluate = () =>
        new Promise((resolve) => {
          const id = ++counter;
          pending.set(id, resolve);
          ws.send(
            JSON.stringify({
              id,
              method: 'Runtime.evaluate',
              params: { expression: 'window.audioTest', returnByValue: true },
            }),
          );
        });
      let result;
      while (Date.now() < deadline) {
        result = (await evaluate()).result?.result?.value;
        if (result) break;
        await pause(50);
      }
      expect(result).toMatchObject({
        status: 'PASS',
        cycles: ['setup', 'cleanup', 'setup', 'cleanup', 'setup', 'cleanup'],
      });
    } finally {
      if (shutdown) await Promise.race([shutdown(), pause(2000)]);
      ws?.close();
      process?.kill();
      await server.close();
      await pause(100);
      // This is exclusively the fresh test-owned temporary browser profile.
      try {
        rmSync(profile, {
          recursive: true,
          force: true,
          maxRetries: 10,
          retryDelay: 100,
        });
      } catch (error) {
        warn('Temporary browser profile cleanup failed:', profile, error);
      }
    }
  },
  40000,
);
