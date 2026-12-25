import { fileURLToPath } from 'node:url';
import {
  createStaticHandler,
  parseAllowedOrigins,
  parsePort,
} from './http-handler.js';
import { createLobbyServer } from './lobby.js';

const clientDistDir = fileURLToPath(
  new URL('../../../client/dist/app', import.meta.url),
);
const port = parsePort(process.env.PORT, 3001);
const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
const requestListener = createStaticHandler(clientDistDir);

const server = createLobbyServer(undefined, {}, undefined, undefined, {
  requestListener,
  allowedOrigins,
  allowMissingOriginForSafeGet: true,
});

// Keep-alive slightly above common proxy idle windows; headersTimeout exceeds keepAliveTimeout.
server.http.keepAliveTimeout = 65_000;
server.http.headersTimeout = 66_000;
server.http.requestTimeout = 30_000;

server.http.listen(port, '0.0.0.0', () =>
  console.log(`Server listening on http://0.0.0.0:${port}`),
);

let closing = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    if (closing) return;
    closing = true;
    const forceExit = setTimeout(() => {
      server.http.closeAllConnections?.();
      process.exit(1);
    }, 5_000);
    forceExit.unref();
    void server
      .close()
      .then(() => {
        clearTimeout(forceExit);
        process.exit(0);
      })
      .catch(() => {
        clearTimeout(forceExit);
        process.exit(1);
      });
    server.http.closeIdleConnections?.();
  });
}
