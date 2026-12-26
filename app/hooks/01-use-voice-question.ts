/**
 * 01-use-voice-question.ts — The microphone in the search box
 *
 * Press, speak, and the question stands in the box. The recording stops by
 * itself when the visitor stops speaking, goes to our own listener
 * (/api/listen) and is not kept. The text is shown, never searched at once:
 * a name heard wrongly can be put right first.
 *
 * EVERY RECORDING IS SENT. The page measures the loudness only to know when to
 * stop; whether something was said is for the speech program to say. Until 26
 * December 2026 the page threw away what it took for silence, and on real
 * phones and laptops that was the question.
 *
 * The browser's own listener does the work only where nothing can be recorded,
 * or after ours did not answer (Chrome sends that sound to Google, Safari to
 * Apple).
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
  whatWasRecorded,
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
/** The browser's listener is asked to end; if it does not say so in this time, we go on without it. */
const LAST_WORDS_MS = 3_000;

export function useVoiceQuestion(onText: (text: string) => void) {
  const [state, setState] = useState<VoiceState>("idle");
  const [available, setAvailable] = useState(false);
  const [recorded, setRecorded] = useState("");
  const ownIsDown = useRef(false);
  const stopNow = useRef<(() => void) | null>(null);
  const dropNow = useRef<(() => void) | null>(null);
  const say = useRef(onText);

  useEffect(() => {
    say.current = onText;
  }, [onText]);

  useEffect(() => {
    let here = true;
    queueMicrotask(() => {
      if (here) setAvailable(canRecord() || browserListener() !== null);
    });
    return () => {
      here = false;
      dropNow.current?.();
    };
  }, []);

  const record = useCallback(async () => {
    setState("listening");
    setRecorded("");
    let gone = false;
    dropNow.current = () => {
      gone = true;
    };
    // Our server may be asleep; it wakes up while the visitor speaks.
    void fetch("/api/listen").catch(() => undefined);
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
    let source: MediaStreamAudioSourceNode | null = null;
    const letGo = () => {
      source?.disconnect();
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
    // Kept in a name until the end: a browser may clear away a source nobody holds, and the meter goes blind.
    source = context.createMediaStreamSource(stream);
    source.connect(meter);
    const wave = new Float32Array(meter.fftSize);
    const watch = new SpeechWatch();
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (context.state !== "running") void context.resume().catch(() => undefined);
      meter.getFloatTimeDomainData(wave);
      let sum = 0;
      for (const v of wave) sum += v * v;
      const heard = watch.hear(Math.sqrt(sum / wave.length), now - last);
      last = now;
      if (heard === "finished") finish();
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
      const end = (state: VoiceState, status?: number) => {
        setRecorded(whatWasRecorded(watch.totalMs, watch.loudest, status));
        setState(state);
      };
      if (parts.length === 0) return end("silent");
      setState("writing");
      const kind = recorder.mimeType || type || "audio/webm";
      try {
        const recording = new Blob(parts, { type: kind });
        const reply = await askUntilFree(() =>
          fetch("/api/listen", { method: "POST", headers: { "Content-Type": kind }, body: recording }),
        );
        const body = (await reply.json().catch(() => ({}))) as { text?: string; silent?: boolean };
        if (gone) return;
        if (reply.status === 503) end("busy", 503);
        else if (!reply.ok) {
          // Our listener is down: the next press asks the browser's own, where there is one.
          ownIsDown.current = reply.status === 502;
          end("failed", reply.status);
        } else if (!body.text) end(body.silent ? "silent" : "nothing");
        else {
          say.current(body.text);
          setState("check");
        }
      } catch {
        if (!gone) end("failed");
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
    let over = false;
    let limit = 0;
    const end = () => {
      if (over) return;
      over = true;
      window.clearTimeout(limit);
      stopNow.current = null;
      setState(heard ? "check" : (problem ?? "nothing"));
    };
    // Some browsers never say that they have ended.
    const finish = () => {
      window.clearTimeout(limit);
      limit = window.setTimeout(end, LAST_WORDS_MS);
      recognition.stop();
    };
    limit = window.setTimeout(finish, MAX_QUESTION_MS);
    recognition.onresult = (event) => {
      if (over) return;
      heard = joinHeard(Array.from(event.results, (result) => result[0].transcript));
      if (heard) say.current(heard);
    };
    recognition.onerror = (event) => {
      problem = problemFrom(event.error);
    };
    recognition.onend = end;
    stopNow.current = finish;
    dropNow.current = () => {
      over = true;
      window.clearTimeout(limit);
      recognition.abort();
    };
    setState("listening");
    setRecorded("");
    try {
      recognition.start();
    } catch {
      problem = "failed";
      end();
    }
  }, []);

  /** The microphone button: start, or finish now. */
  const press = useCallback(() => {
    if (state === "writing") return;
    if (state === "listening") stopNow.current?.();
    else if (canRecord() && !(ownIsDown.current && browserListener())) void record();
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

  return { state, recorded, available, press, settle, cancel };
}
