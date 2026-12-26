/**
 * 01-use-voice-question.ts — The microphone in the search box
 *
 * FIRST RECORD, THEN WRITE (the owner, 26 December 2026). The visitor presses,
 * speaks, and presses "I have finished". Nothing on this page decides that
 * somebody has finished or that nothing was said: earlier versions did, and on
 * real phones and laptops they threw questions away. Only after 30 seconds the
 * recording ends by itself.
 *
 * The finished recording is opened here, brought to an even loudness, and goes
 * to our own listener (/api/listen), where it is not kept. The text is shown,
 * never searched at once: a name heard wrongly can be put right first. When no
 * words came out, the visitor can play the recording and hear what the
 * microphone caught.
 *
 * The browser's own listener does the work only where nothing can be recorded,
 * or after ours did not answer (Chrome sends that sound to Google, Safari to
 * Apple).
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LISTENER_RATE,
  MAX_QUESTION_MS,
  NO_SOUND_LEVEL,
  PLAIN_MICROPHONE,
  RECORDING_BITS_PER_SECOND,
  askUntilFree,
  barHeight,
  joinHeard,
  listeningLanguage,
  madeReady,
  pickRecordingType,
  problemFrom,
  wavFile,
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

/** Opens the finished recording as 16,000 numbers a second, one channel. */
async function openRecording(recording: Blob): Promise<Float32Array> {
  const buffer = await new OfflineAudioContext(1, 1, LISTENER_RATE).decodeAudioData(await recording.arrayBuffer());
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  return channels[0].map((_, i) => channels.reduce((sum, channel) => sum + channel[i], 0) / channels.length);
}

/**
 * Moves the bars with the voice. Only something to look at: on some devices it
 * measures nothing, and the recording is good all the same.
 */
function followVoice(stream: MediaStream, show: (height: number) => void): () => void {
  try {
    const context = new AudioContext();
    const meter = context.createAnalyser();
    const source = context.createMediaStreamSource(stream);
    source.connect(meter);
    const wave = new Float32Array(meter.fftSize);
    const timer = window.setInterval(() => {
      if (context.state !== "running") void context.resume().catch(() => undefined);
      meter.getFloatTimeDomainData(wave);
      show(barHeight(Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length)));
    }, STEP_MS);
    return () => {
      window.clearInterval(timer);
      source.disconnect();
      void context.close().catch(() => undefined);
      show(0);
    };
  } catch {
    return () => undefined;
  }
}

/** The browser's listener is asked to end; if it does not say so in this time, we go on without it. */
const LAST_WORDS_MS = 3_000;

export function useVoiceQuestion(onText: (text: string) => void) {
  const [state, setState] = useState<VoiceState>("idle");
  const [available, setAvailable] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [microphone, setMicrophone] = useState("");
  const [recorded, setRecorded] = useState("");
  const [recording, setRecording] = useState<Blob | null>(null);
  /** The moving bars; their height is written straight into the page, ten times a second. */
  const bars = useRef<HTMLDivElement>(null);
  const ownIsDown = useRef(false);
  const otherWay = useRef(false);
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

  const begin = useCallback(() => {
    setState("listening");
    setSeconds(0);
    setMicrophone("");
    setRecorded("");
    setRecording(null);
  }, []);

  const record = useCallback(async () => {
    begin();
    let gone = false;
    dropNow.current = () => {
      gone = true;
    };
    // Our server may be asleep; it wakes up while the visitor speaks.
    void fetch("/api/listen").catch(() => undefined);

    let stream: MediaStream;
    try {
      // After a silent recording the next one leaves every setting to the browser.
      stream = await navigator.mediaDevices.getUserMedia({ audio: otherWay.current ? true : PLAIN_MICROPHONE });
    } catch (error) {
      if (!gone) setState(problemFrom((error as DOMException)?.name));
      return;
    }
    const letGo = () => stream.getTracks().forEach((track) => track.stop());
    if (gone) {
      letGo();
      return;
    }
    const name = stream.getAudioTracks()[0]?.label ?? "";
    setMicrophone(name);

    const type = pickRecordingType((t) => MediaRecorder.isTypeSupported(t));
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        ...(type ? { mimeType: type } : {}),
        audioBitsPerSecond: RECORDING_BITS_PER_SECOND,
      });
    } catch {
      letGo();
      setState("failed");
      return;
    }
    const finish = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };
    const stopFollowing = followVoice(stream, (height) => {
      bars.current?.style.setProperty("--voice", height.toFixed(2));
    });
    const began = performance.now();
    const passed = () => Math.round((performance.now() - began) / 1_000);
    const timer = window.setInterval(() => setSeconds(passed()), 1_000);
    const limit = window.setTimeout(finish, MAX_QUESTION_MS);

    const parts: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) parts.push(event.data);
    };
    recorder.onstop = async () => {
      const length = Math.max(1, passed());
      window.clearInterval(timer);
      window.clearTimeout(limit);
      stopFollowing();
      letGo();
      stopNow.current = null;
      if (gone) return;
      setState("writing");
      const kind = recorder.mimeType || type || "audio/webm";
      const whole = new Blob(parts, { type: kind });
      let level: number | undefined;
      const end = (state: VoiceProblem, status?: number) => {
        if (gone) return;
        if (state === "silent" || state === "nothing") otherWay.current = !otherWay.current;
        setRecorded(whatWasRecorded({ seconds: length, level, microphone: name, status }));
        setRecording(whole.size > 0 ? whole : null);
        setState(state);
      };
      if (whole.size === 0) return end("silent");
      let toSend = whole;
      try {
        const ready = madeReady(await openRecording(whole));
        level = ready.level;
        if (level < NO_SOUND_LEVEL) return end("silent");
        toSend = new Blob([wavFile(ready.sound)], { type: "audio/wav" });
      } catch {
        // This browser cannot open its own recording; the listener can.
      }
      if (gone) return;
      try {
        const reply = await askUntilFree(() =>
          fetch("/api/listen", { method: "POST", headers: { "Content-Type": toSend.type || kind }, body: toSend }),
        );
        const body = (await reply.json().catch(() => ({}))) as { text?: string };
        if (gone) return;
        if (reply.status === 503) end("busy", 503);
        else if (!reply.ok) {
          // Our listener is down: the next press asks the browser's own, where there is one.
          ownIsDown.current = reply.status === 502;
          end("failed", reply.status);
        } else if (!body.text) end("nothing");
        else {
          say.current(body.text);
          setState("check");
        }
      } catch {
        end("failed");
      }
    };
    stopNow.current = finish;
    dropNow.current = () => {
      gone = true;
      finish();
    };
    recorder.start();
  }, [begin]);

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
    begin();
    try {
      recognition.start();
    } catch {
      problem = "failed";
      end();
    }
  }, [begin]);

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
    setRecording(null);
    setState("idle");
  }, []);

  /** The visitor types or asks: the note under the box has done its work. */
  const settle = useCallback(() => {
    setState((now) => (now === "listening" || now === "writing" ? now : "idle"));
  }, []);

  return { state, seconds, microphone, recorded, recording, bars, available, press, settle, cancel };
}
