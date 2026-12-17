'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/* eslint-disable @typescript-eslint/no-explicit-any */
function getCtor(): any {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function speechSupported(): boolean {
  return getCtor() !== null;
}

export type SpeechError = 'denied' | 'nothing' | 'failed' | null;

/**
 * Thin wrapper over the browser's speech recognition. It streams what it hears
 * through onText (so the words appear as they are spoken) and calls onDone with
 * the final sentence. Where the browser has no recognition, supported is false
 * and the sheet falls back to typing.
 */
export function useSpeech(lang: string, onText: (text: string) => void, onDone: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<SpeechError>(null);
  const recRef = useRef<any>(null);
  const textRef = useRef('');
  const cb = useRef({ onText, onDone });
  cb.current = { onText, onDone };

  useEffect(() => {
    setSupported(speechSupported());
    return () => recRef.current?.abort?.();
  }, []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    setError(null);
    textRef.current = '';
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      let text = '';
      for (let i = 0; i < event.results.length; i++) text += event.results[i][0].transcript;
      textRef.current = text;
      cb.current.onText(text);
    };
    rec.onerror = (event: any) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') setError('denied');
      else if (event.error === 'no-speech') setError('nothing');
      else if (event.error !== 'aborted') setError('failed');
    };
    rec.onend = () => {
      setListening(false);
      const heard = textRef.current.trim();
      if (heard) cb.current.onDone(heard);
      else setError((e) => e ?? 'nothing');
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setError('failed');
    }
  }, [lang]);

  const stop = useCallback(() => recRef.current?.stop?.(), []);

  return { supported, listening, error, start, stop };
}
