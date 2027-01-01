import { resolveUrl } from '@yallabroker/core';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

const UPDATE_EVERY_MS = 250;
/** The phone says nothing when a call holds the sound, or when the server never answers. */
const PATIENCE_MS = 20_000;
/** Aloud, also in silent mode and after a recording, which leaves the phone in its own mode. */
const ALOUD = { allowsRecording: false, playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false, shouldRouteThroughEarpiece: false } as const;

/** Stops the voice note that plays now: only one plays at a time. */
let stopCurrent: (() => void) | null = null;

/** For a recording that begins: nothing may play into it, not even a note that is still loading. */
export function stopVoiceNotes() {
  stopCurrent?.();
  stopCurrent = null;
}

/** Plays one voice note. The phone's player is made at the first press, so a long chat stays light. */
export function useVoiceNote(newestUrl: string, recordedSeconds: number | null) {
  // The server signs a new link at every reload, and a new one starts the player over. So the link
  // of the first press stays until it fails. Then the newest one gets one chance by itself.
  const [source, setSource] = useState<{ url: string; isLastChance: boolean }>();
  const [wanted, setWanted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<AudioStatus>();
  const player = useRef<AudioPlayer>(null);
  const hasSound = useRef(false);

  const hush = useCallback(() => {
    player.current?.pause();
    setWanted(false);
  }, []);
  const stop = useCallback(() => {
    if (stopCurrent === hush) stopCurrent = null;
    hush();
  }, [hush]);

  const speak = useCallback(async (target: AudioPlayer) => {
    if (stopCurrent !== hush) stopCurrent?.();
    stopCurrent = hush;
    hasSound.current = false;
    await setAudioModeAsync(ALOUD).catch(() => undefined);
    // Stopped, or gone, in the meantime.
    if (stopCurrent === hush && player.current === target) target.play();
  }, [hush]);

  const load = (isLastChance: boolean) => {
    setStatus(undefined);
    setSource({ url: newestUrl, isLastChance });
  };

  const giveUp = useCallback(() => {
    stop();
    setFailed(true);
  }, [stop]);

  const onStatus = useEffectEvent((now: AudioStatus) => {
    if (now.error) {
      if (source && !source.isLastChance && source.url !== newestUrl) return load(true);
      return giveUp();
    }
    setStatus(now);
    if (now.didJustFinish) {
      // Paused first: a player that is at its end plays again when it goes back to the start.
      stop();
      void player.current?.seekTo(0).catch(() => undefined);
    } else if (now.playing) {
      hasSound.current = true;
      setWanted(true);
    } else if (hasSound.current && !now.isBuffering) setWanted(false); // The phone stopped it: a call, or another app.
  });

  useEffect(() => {
    if (!source) return;
    const next = createAudioPlayer({ uri: resolveUrl(source.url) }, { updateInterval: UPDATE_EVERY_MS });
    player.current = next;
    const updates = next.addListener('playbackStatusUpdate', (now) => onStatus(now));
    void speak(next);
    return () => {
      updates.remove();
      player.current = null;
      next.pause();
      next.remove();
      // On Android `remove` only forgets the player. This frees it.
      next.release();
    };
  }, [source, speak]);
  useEffect(() => () => {
    if (stopCurrent === hush) stopCurrent = null;
  }, [hush]);

  const position = status?.currentTime ?? 0;
  // Recordings of a browser often have no duration in the file. Android cannot jump inside those.
  const fileSeconds = status && Number.isFinite(status.duration) ? status.duration : 0;
  const total = Math.max(fileSeconds || recordedSeconds || 0, position);
  const state: 'failed' | 'stopped' | 'playing' | 'loading' = failed ? 'failed' : !wanted ? 'stopped' : status?.playing && !status.isBuffering ? 'playing' : 'loading';
  useEffect(() => {
    if (state !== 'loading') return;
    const timer = setTimeout(giveUp, PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [state, giveUp]);

  return {
    state,
    position,
    total,
    canSeek: fileSeconds > 0,
    toggle: () => {
      if (wanted) return stop();
      setWanted(true);
      setFailed(false);
      if (failed || !player.current) load(failed);
      else void speak(player.current);
    },
    seek: (seconds: number) => {
      const to = Math.min(total, Math.max(0, seconds));
      setStatus((now) => now && { ...now, currentTime: to });
      void player.current?.seekTo(to).catch(() => undefined);
    },
  };
}
