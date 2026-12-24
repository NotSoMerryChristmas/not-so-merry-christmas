import { createLobbyServer } from './lobby.js';
const server = createLobbyServer();
const port = Number(process.env.PORT ?? 3001);
server.http.listen(port, '127.0.0.1', () =>
  console.log(`Lobby server listening on http://127.0.0.1:${port}`),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    void server.close();
  });
