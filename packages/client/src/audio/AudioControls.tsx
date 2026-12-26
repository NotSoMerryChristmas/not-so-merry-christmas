import { useEffect, useId, useRef, useState } from 'react';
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
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    audio.mount();
    return () => {
      clear();
      audio.destroy();
    };
  }, [audio, clear]);
  return (
    <section
      className="audio-settings"
      aria-label="Audio controls"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        toggle.current?.focus();
      }}
    >
      <button
        ref={toggle}
        type="button"
        className="audio-settings-toggle"
        aria-label="Sound settings"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <svg
          viewBox="0 0 28 26"
          width="28"
          height="26"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M7 10h4l5-4v14l-5-4H7zM19 9q5 4 0 8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </button>
      <div id={panelId} className="audio-settings-panel" hidden={!open}>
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
    </section>
  );
}
