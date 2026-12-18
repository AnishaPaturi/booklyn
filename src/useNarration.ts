import { useEffect, useRef, useState } from 'react';
import { readText, phrases } from './readText';
import type { BookRecord } from './types';

export function useNarration(account: string, book: BookRecord, pauseAudio: () => void) {
  const [mode, setMode] = useState<'standard' | 'cast' | null>(null);
  const [message, setMessage] = useState('');
  const [rate, setRate] = useState(1);
  const speed = useRef(rate);
  speed.current = rate;
  const session = useRef<AbortController | null>(null);

  function stop() {
    session.current?.abort();
    session.current = null;
    window.speechSynthesis?.cancel();
    setMode(null);
    setMessage('');
  }

  useEffect(() => {
    window.addEventListener('booklyn:stopSpeech', stop);
    return () => {
      window.removeEventListener('booklyn:stopSpeech', stop);
      stop();
    };
  }, [account, book.id]);

  async function toggle(cast = false) {
    stop();
    const next = cast ? 'cast' : 'standard';
    if (mode === next) return;
    if (!window.speechSynthesis) return setMessage('Speech is unavailable in this browser.');
    const voices = speechSynthesis.getVoices();
    if (cast && voices.length < 2)
      return setMessage('Multi-Voice needs two installed voices. Try again once voices load.');
    if (
      cast &&
      !window.confirm(
        'Send book passages to Gemini as you listen for speaker identification? Your device will read them aloud.',
      )
    )
      return;
    pauseAudio();
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    setMode(next);
    setMessage('Preparing narration…');
    try {
      const parts = phrases(await readText(account, book));
      if (!parts.length) throw Error('No readable text found.');
      const primary = voices.find((v) => v.default) || voices[0];
      const pool = [
        primary,
        ...voices.filter((v) => v !== primary && v.lang.split('-')[0] === primary.lang.split('-')[0]),
      ];
      if (pool.length === 1) pool.push(...voices.filter((v) => v !== primary));
      const speakers = new Map([['narrator', 0]]);
      for (let start = 0; start < parts.length; start += 16) {
        if (signal.aborted) return;
        const lines = parts.slice(start, start + 16);
        let roles: string[] = [];
        if (cast) {
          const result = await fetch('/api/cast', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lines }),
            signal,
          }).catch(() => null);
          if (result?.ok) roles = await result.json();
        }
        for (const [i, text] of lines.entries()) {
          if (signal.aborted) return;
          const role = roles[i]?.trim().toLowerCase() || (/^[“"]/.test(text) ? 'dialogue' : 'narrator');
          if (!speakers.has(role))
            speakers.set(role, 1 + ((speakers.size - 1) % Math.max(1, pool.length - 1)));
          const utter = new SpeechSynthesisUtterance(text);
          utter.rate = speed.current;
          if (cast) utter.voice = pool[speakers.get(role)!];
          setMessage(
            [
              !book.audiobookAvailable ? '' : 'Back cover',
              cast && !roles.length ? 'AI unavailable · local dialogue mode' : '',
              utter.voice?.name,
              start + i + 1 + '/' + parts.length,
            ]
              .filter(Boolean)
              .join(' · '),
          );
          await new Promise<void>((resolve, reject) => {
            utter.onend = () => resolve();
            utter.onerror = () => reject(Error('Speech failed. Check installed voices.'));
            speechSynthesis.speak(utter);
          });
        }
      }
      if (!signal.aborted) stop();
    } catch (err) {
      if (signal.aborted) return;
      setMode(null);
      setMessage(
        err instanceof Error && /^(Import|Speech|No readable|Text archive)/.test(err.message)
          ? err.message
          : 'Could not read this edition. Try TXT, DOCX, EPUB or a text PDF.',
      );
    }
  }
  return { mode, message, rate, setRate, toggle, stop };
}
