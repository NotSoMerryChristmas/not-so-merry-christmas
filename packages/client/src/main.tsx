import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { createPhaserAdapter } from './factory/adapter.js';
import { createSocketRoomClient } from './room/socketClient.js';
import { createRoomStore } from './room/store.js';
import './styles.css';
import { createPlayback } from './audio/playback.js';
import { createAudioSession, withAudio } from './audio/session.js';
import { AudioControls } from './audio/AudioControls.js';

// One live room client for the page; it opens the Socket.IO connection lazily
// on the first room request. The mock client remains for tests only.
const audio = createPlayback();
const sessionAudio = createAudioSession(audio);
const store = createRoomStore(
  withAudio(createSocketRoomClient(), sessionAudio),
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AudioControls
      audio={audio}
      clear={sessionAudio.clear}
      cancelPending={sessionAudio.cancelPending}
    />
    <div
      onClickCapture={(event) => {
        const target = event.target as HTMLElement;
        const button = target.closest('button');
        if (
          button &&
          button.closest('form') &&
          !store.getState().session &&
          !button.disabled &&
          button.getAttribute('aria-disabled') !== 'true'
        )
          audio.play('switch');
      }}
    >
      <App
        store={store}
        createAdapter={(container, callbacks) =>
          createPhaserAdapter(container, callbacks, sessionAudio.annotate)
        }
      />
    </div>
  </StrictMode>,
);
