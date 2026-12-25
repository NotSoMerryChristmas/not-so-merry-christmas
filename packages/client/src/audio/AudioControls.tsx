import { useEffect, useState } from 'react';
import type { Playback } from './playback.js';
import './AudioControls.css';
export function AudioControls({
  audio,
  clear,
  cancelPending,
}: {
  audio: Playback;
  clear(): void;
  cancelPending(): void;
}) {
  const [muted, mute] = useState(false);
  useEffect(() => {
    audio.mount();
    return () => {
      clear();
      audio.destroy();
    };
  }, [audio, clear]);
  return (
    <section className="audio-settings" aria-label="Audio controls">
      <details
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }}
      >
        <summary>Sound settings</summary>
        <div className="audio-settings-panel">
          <button type="button" onClick={() => void audio.enable()}>
            Enable audio
          </button>
          <button
            type="button"
            aria-pressed={muted}
            onClick={() => {
              const next = !muted;
              mute(next);
              cancelPending();
              audio.mute(next);
              if (!next) void audio.enable();
            }}
          >
            Mute audio
          </button>
          <label>
            Audio volume{' '}
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              defaultValue="0.5"
              onChange={(event) => audio.volume(Number(event.target.value))}
            />
          </label>
        </div>
      </details>
    </section>
  );
}
