import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { createPhaserAdapter } from './factory/adapter.js';
import { createSocketRoomClient } from './room/socketClient.js';
import { createRoomStore } from './room/store.js';
import './styles.css';

// One live room client for the page; it opens the Socket.IO connection lazily
// on the first room request. The mock client remains for tests only.
const store = createRoomStore(createSocketRoomClient());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={store} createAdapter={createPhaserAdapter} />
  </StrictMode>,
);
