import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { createMockRoomClient, MOCK_FAILURES } from './room/mockClient.js';
import { createRoomStore } from './room/store.js';
import './styles.css';

// The only place that chooses the mock; swap the client here for live rooms.
const store = createRoomStore(createMockRoomClient());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={store} />
    <aside>
      Mock mode. Failing join codes: {Object.keys(MOCK_FAILURES).join(', ')}
    </aside>
  </StrictMode>,
);
