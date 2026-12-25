export const cues = [
  'midnight-dispatch',
  'switch',
  'room-joined',
  'boot',
  'pencil',
  'relay',
  'spring-set',
  'spring-release',
  'bolt',
  'gift-secured',
  'clock-out',
] as const;
export type Cue = (typeof cues)[number];
const assets: Record<Cue, string> = {
  'midnight-dispatch': new URL(
    '../../../../assets/audio/midnight-dispatch.wav',
    import.meta.url,
  ).href,
  switch: new URL('../../../../assets/audio/switch.wav', import.meta.url).href,
  'room-joined': new URL(
    '../../../../assets/audio/room-joined.wav',
    import.meta.url,
  ).href,
  boot: new URL('../../../../assets/audio/boot.wav', import.meta.url).href,
  pencil: new URL('../../../../assets/audio/pencil.wav', import.meta.url).href,
  relay: new URL('../../../../assets/audio/relay.wav', import.meta.url).href,
  'spring-set': new URL(
    '../../../../assets/audio/spring-set.wav',
    import.meta.url,
  ).href,
  'spring-release': new URL(
    '../../../../assets/audio/spring-release.wav',
    import.meta.url,
  ).href,
  bolt: new URL('../../../../assets/audio/bolt.wav', import.meta.url).href,
  'gift-secured': new URL(
    '../../../../assets/audio/gift-secured.wav',
    import.meta.url,
  ).href,
  'clock-out': new URL(
    '../../../../assets/audio/clock-out.wav',
    import.meta.url,
  ).href,
};

/** One context, one music source and one replaceable effect; never queue cues. */
export function createPlayback(makeContext = () => new AudioContext()) {
  let context: AudioContext | undefined;
  const buffers = new Map<Cue, AudioBuffer>();
  let gain: GainNode | undefined;
  let music: AudioBufferSourceNode | undefined;
  let effect: AudioBufferSourceNode | undefined;
  let generation = 0;
  let enabled = false,
    muted = false,
    active = false,
    musicAllowed = true;
  let volume = 0.5;
  let abort: AbortController | undefined;
  function stop() {
    music?.stop();
    effect?.stop();
    music = effect = undefined;
  }
  function play(cue: Cue) {
    if (
      !active ||
      !enabled ||
      muted ||
      !context ||
      context.state !== 'running' ||
      !gain
    )
      return;
    const buffer = buffers.get(cue);
    if (!buffer) return;
    const loop = cue === 'midnight-dispatch';
    if (loop && (music || !musicAllowed)) return;
    if (!loop) effect?.stop();
    const source = context.createBufferSource();
    const level = context.createGain();
    source.buffer = buffer;
    source.loop = loop;
    level.gain.value = loop ? 0.25 : 0.7;
    source.connect(level);
    level.connect(gain);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      if (effect === source) effect = undefined;
    };
    if (loop) music = source;
    else effect = source;
    source.start();
  }
  return {
    play,
    mount() {
      // Effect replay follows destroy(): begin a fresh, inactive-until-opt-in
      // menu lifecycle instead of inheriting cleanup's silence policy.
      if (!active) musicAllowed = true;
      active = true;
    },
    reset(allowMusic: boolean) {
      generation++;
      abort?.abort();
      abort = undefined;
      musicAllowed = allowMusic;
      stop();
      if (allowMusic) play('midnight-dispatch');
    },
    async enable() {
      if (!active) return;
      enabled = true;
      const epoch = generation;
      try {
        context ??= makeContext();
        if (!gain) {
          gain = context.createGain();
          gain.connect(context.destination);
        }
        gain.gain.value = muted ? 0 : volume;
        await context.resume();
        if (epoch !== generation || !active || muted) return;
        const loadingContext = context;
        if (buffers.size !== cues.length && !abort) {
          abort = new AbortController();
          const signal = abort.signal;
          await Promise.all(
            cues.map(async (cue) => {
              const url = assets[cue];
              if (!url) throw new Error('Missing audio asset');
              const response = await fetch(url, { signal });
              if (!response.ok) throw new Error('Audio unavailable');
              const bytes = await response.arrayBuffer();
              if (epoch !== generation || !active) return;
              const buffer = await loadingContext.decodeAudioData(bytes);
              if (epoch === generation && active) buffers.set(cue, buffer);
            }),
          );
        }
        if (epoch === generation && active && !muted) play('midnight-dispatch');
      } catch {
        // Invalidate sibling decodes too; an explicit later enable may retry.
        if (epoch === generation) {
          generation++;
          abort?.abort();
          abort = undefined;
          buffers.clear();
          stop();
        }
      }
    },
    mute(value: boolean) {
      muted = value;
      generation++;
      abort?.abort();
      abort = undefined;
      stop();
      if (gain) gain.gain.value = value ? 0 : volume;
    },
    volume(value: number) {
      volume = Math.max(0, Math.min(1, value));
      if (gain) gain.gain.value = muted ? 0 : volume;
    },
    destroy() {
      active = enabled = false;
      generation++;
      abort?.abort();
      abort = undefined;
      stop();
      buffers.clear();
      gain?.disconnect();
      gain = undefined;
      const retiringContext = context;
      context = undefined;
      void retiringContext?.close().catch(() => {
        /* Already closed/removed device. */
      });
    },
  };
}
export type Playback = ReturnType<typeof createPlayback>;
