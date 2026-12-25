/**
 * 01-use-voice-question.ts — The microphone in the search box
 *
 * Press, speak, and the question stands in the box. The recording stops by
 * itself when the visitor stops speaking, goes to our own listener
 * (/api/listen) and is not kept. The text is shown, never searched at once:
 * a name heard wrongly can be put right first.
 *
 * Until our listener answers on the server, the browser's own listener does
 * the work (Chrome sends that sound to Google, Safari to Apple).
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAX_QUESTION_MS,
  RECORDING_BITS_PER_SECOND,
  SpeechWatch,
  askUntilFree,
  joinHeard,
  listeningLanguage,
  pickRecordingType,
  problemFrom,
  type VoiceProblem,
} from "@/app/lib/32-voice-question";

export type VoiceState = "idle" | "listening" | "writing" | "check" | VoiceProblem;

type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function browserListener(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const canRecord = () =>
  typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";

const STEP_MS = 100;

export function useVoiceQuestion(onText: (text: string) => void) {
  const [state, setState] = useState<VoiceState>("idle");
  const [available, setAvailable] = useState(false);
  const ownListener = useRef(false);
  const stopNow = useRef<(() => void) | null>(null);
  const dropNow = useRef<(() => void) | null>(null);
  const say = useRef(onText);

  useEffect(() => {
    say.current = onText;
  }, [onText]);

  useEffect(() => {
    let here = true;
    const browser = browserListener() !== null;
    queueMicrotask(() => {
      if (here) setAvailable((now) => now || browser);
    });
    if (canRecord()) {
      fetch("/api/listen")
        .then((reply) => (reply.ok ? reply.json() : { ready: false }))
        .then((body: { ready?: boolean }) => {
          if (!here || body.ready !== true) return;
          ownListener.current = true;
          setAvailable(true);
        })
        .catch(() => undefined);
    }
    return () => {
      here = false;
      dropNow.current?.();
    };
  }, []);

  const record = useCallback(async () => {
    setState("listening");
    let gone = false;
    dropNow.current = () => {
      gone = true;
    };
    // Made inside the press: iPhone starts sound only for a touch.
    const Context =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const context = new Context();
    void context.resume();

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      void context.close();
      if (!gone) setState(problemFrom((error as DOMException)?.name));
      return;
    }
    const letGo = () => {
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    };
    if (gone) {
      letGo();
      return;
    }

    const type = pickRecordingType((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(stream, {
      ...(type ? { mimeType: type } : {}),
      audioBitsPerSecond: RECORDING_BITS_PER_SECOND,
    });
    const finish = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };

    const meter = context.createAnalyser();
    meter.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(meter);
    const wave = new Float32Array(meter.fftSize);
    const watch = new SpeechWatch();
    let nothing = false;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      meter.getFloatTimeDomainData(wave);
      let sum = 0;
      for (const v of wave) sum += v * v;
      const heard = watch.hear(Math.sqrt(sum / wave.length), now - last);
      last = now;
      if (heard === "listening") return;
      nothing = heard === "nothing";
      finish();
    }, STEP_MS);
    const limit = window.setTimeout(finish, MAX_QUESTION_MS + 1_000);

    const parts: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) parts.push(event.data);
    };
    recorder.onstop = async () => {
      window.clearInterval(timer);
      window.clearTimeout(limit);
      letGo();
      stopNow.current = null;
      if (gone) return;
      if (nothing || parts.length === 0) {
        setState("nothing");
        return;
      }
      setState("writing");
      const kind = recorder.mimeType || type || "audio/webm";
      try {
        const recording = new Blob(parts, { type: kind });
        const reply = await askUntilFree(() =>
          fetch("/api/listen", { method: "POST", headers: { "Content-Type": kind }, body: recording }),
        );
        const body = (await reply.json()) as { text?: string };
        if (gone) return;
        if (reply.status === 503) setState("busy");
        else if (!reply.ok) {
          // Our listener is down: the next press asks the browser's own, where there is one.
          if (reply.status === 502) ownListener.current = browserListener() === null;
          setState("failed");
        }
        else if (!body.text) setState("nothing");
        else {
          say.current(body.text);
          setState("check");
        }
      } catch {
        if (!gone) setState("failed");
      }
    };
    stopNow.current = finish;
    dropNow.current = () => {
      gone = true;
      finish();
    };
    recorder.start();
  }, []);

  const askBrowser = useCallback(() => {
    const Ctor = browserListener();
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = listeningLanguage(navigator.language);
    let heard = "";
    let problem: VoiceProblem | null = null;
    let gone = false;
    recognition.onresult = (event) => {
      heard = joinHeard(Array.from(event.results, (result) => result[0].transcript));
      if (heard) say.current(heard);
    };
    recognition.onerror = (event) => {
      problem = problemFrom(event.error);
    };
    recognition.onend = () => {
      stopNow.current = null;
      if (!gone) setState(heard ? "check" : (problem ?? "nothing"));
    };
    stopNow.current = () => recognition.stop();
    dropNow.current = () => {
      gone = true;
      recognition.abort();
    };
    setState("listening");
    try {
      recognition.start();
    } catch {
      stopNow.current = null;
      setState("failed");
    }
  }, []);

  /** The microphone button: start, or finish now. */
  const press = useCallback(() => {
    if (state === "writing") return;
    if (state === "listening") stopNow.current?.();
    else if (ownListener.current) void record();
    else askBrowser();
  }, [state, record, askBrowser]);

  /** The window is closed: let go of the microphone and forget what was said. */
  const cancel = useCallback(() => {
    dropNow.current?.();
    dropNow.current = null;
    stopNow.current = null;
    setState("idle");
  }, []);

  /** The visitor types or asks: the note under the box has done its work. */
  const settle = useCallback(() => {
    setState((now) => (now === "listening" || now === "writing" ? now : "idle"));
  }, []);

  return { state, available, press, settle, cancel };
}
