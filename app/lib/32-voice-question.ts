/**
 * 32-voice-question.ts — The rules for asking by voice (no browser, no React)
 *
 * What the microphone button needs to decide, kept apart from the recording so
 * it can be tested: which kind of recording this browser can make, how the
 * finished recording is made ready for the speech program, what to say when
 * something goes wrong, and which language to ask the browser's own listener for.
 */

/** Longest question we record. The library's listener reads at most 35 seconds. */
export const MAX_QUESTION_MS = 30_000;
/** A recording larger than this is refused; 30 s of speech is about 150 kB. */
export const MAX_RECORDING_BYTES = 1_500_000;
export const RECORDING_BITS_PER_SECOND = 32_000;

/** Chrome, Edge and Firefox make webm; iPhone, iPad and Mac Safari make mp4. */
const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];

/** The first kind this browser can record, or "" to let the browser choose. */
export function pickRecordingType(canRecord: (type: string) => boolean): string {
  return RECORDING_TYPES.find(canRecord) ?? "";
}

/* ── the microphone ───────────────────────────────────────────────────────── */

/**
 * How the microphone is asked for. No echo cancellation: this site plays no
 * sound, so there is no echo, and on some phones and laptops it makes a voice
 * very quiet or cuts it out altogether. No noise suppression: the speech
 * program was made for rooms with noise, not for a voice with holes in it.
 */
export const PLAIN_MICROPHONE: MediaTrackConstraints = {
  channelCount: 1,
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: true,
};

/** Height of the moving bars, 0 to 1, for a loudness (root mean square, 0 to 1). */
export function barHeight(level: number): number {
  if (!(level > 0)) return 0;
  return Math.min(1, Math.max(0, (20 * Math.log10(level) + 60) / 45));
}

/** 7 → "0:07" */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/* ── the finished recording, made ready for the speech program ────────────── */

/** What the speech program works with: 16,000 numbers a second, one channel. */
export const LISTENER_RATE = 16_000;
/** Below this there is no sound in the recording; a real microphone always hisses a little. */
export const NO_SOUND_LEVEL = 0.0002;
const WANTED_LEVEL = 0.1;
const PART = LISTENER_RATE * 0.03;
/** A quarter of a second in parts of 0.03 s: shorter than any word, longer than a tap. */
const PARTS_OF_A_WORD = 8;
const PARTS_OF_A_TAP = 3;
const MARGIN = LISTENER_RATE / 2;
const LOUDEST_ALLOWED = 0.3;
const MOST_LOUDER = 150;

const loudnessOfParts = (sound: Float32Array): number[] =>
  Array.from({ length: Math.floor(sound.length / PART) }, (_, i) => {
    let sum = 0;
    for (let n = i * PART; n < (i + 1) * PART; n += 1) sum += sound[n] * sound[n];
    return Math.sqrt(sum / PART);
  });

/**
 * Brings every voice to the same loudness and takes away the quiet before and
 * after it (half a second stays). Nothing else is changed. `level` is how loud
 * the voice was: what the loudest quarter of a second reaches throughout. The
 * tap on the button is louder than many a voice, but much shorter.
 */
export function madeReady(sound: Float32Array): { sound: Float32Array; level: number } {
  const parts = loudnessOfParts(sound);
  const byLoudness = [...parts].sort((a, b) => b - a);
  const nth = (n: number) => byLoudness[Math.min(n, Math.floor(parts.length / 2))] ?? 0;
  const level = nth(PARTS_OF_A_WORD);
  if (level < NO_SOUND_LEVEL) return { sound, level };
  const isVoice = (loudness: number) => loudness > level * 0.06;
  const from = Math.max(0, parts.findIndex(isVoice) * PART - MARGIN);
  const to = Math.min(sound.length, (parts.findLastIndex(isVoice) + 1) * PART + MARGIN);
  const louder = Math.min(WANTED_LEVEL / level, LOUDEST_ALLOWED / nth(PARTS_OF_A_TAP), MOST_LOUDER);
  return { sound: sound.slice(from, to).map((v) => Math.max(-1, Math.min(1, v * louder))), level };
}

/** The sound as a WAV file, 16 bit, one channel: every program can read it. */
export function wavFile(sound: Float32Array): ArrayBuffer {
  const file = new DataView(new ArrayBuffer(44 + sound.length * 2));
  const word = (at: number, text: string) => [...text].forEach((c, i) => file.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  file.setUint32(4, 36 + sound.length * 2, true);
  word(8, "WAVEfmt ");
  file.setUint32(16, 16, true);
  file.setUint16(20, 1, true);
  file.setUint16(22, 1, true);
  file.setUint32(24, LISTENER_RATE, true);
  file.setUint32(28, LISTENER_RATE * 2, true);
  file.setUint16(32, 2, true);
  file.setUint16(34, 16, true);
  word(36, "data");
  file.setUint32(40, sound.length * 2, true);
  sound.forEach((v, i) => file.setInt16(44 + i * 2, Math.round(v * 32_767), true));
  return file.buffer as ArrayBuffer;
}

/* ── the browser's own listener, used when ours is not there ──────────────── */

/** English as the visitor speaks it; Indian English when the browser is not in English. */
export function listeningLanguage(browserLanguage: string | undefined): string {
  return /^en(-|$)/i.test(browserLanguage ?? "") ? (browserLanguage as string) : "en-IN";
}

/**
 * Joins what the browser heard. Chrome on Android sends the whole sentence
 * again with every result ("why", "why do", "why do we"); adding those up gave
 * "why why do why do we", so a part that repeats the text so far replaces it.
 */
export function joinHeard(parts: readonly string[]): string {
  let text = "";
  for (const part of parts) {
    const next = part.trim();
    if (!next) continue;
    if (!text || next.toLowerCase().startsWith(text.toLowerCase())) text = next;
    else if (!text.toLowerCase().endsWith(next.toLowerCase())) text = `${text} ${next}`;
  }
  return text;
}

/* ── our own listener is busy ─────────────────────────────────────────────── */

/** It writes one question at a time, about a second each, and lets few wait. */
export const WAITS_WHEN_BUSY_MS = [1_500, 3_000];

/** Sends the recording, and again after a short wait while the listener is busy (503). */
export async function askUntilFree<Reply extends { status: number }>(
  send: () => Promise<Reply>,
  wait: (ms: number) => Promise<unknown> = (ms) => new Promise((done) => setTimeout(done, ms)),
): Promise<Reply> {
  let reply = await send();
  for (const ms of WAITS_WHEN_BUSY_MS) {
    if (reply.status !== 503) break;
    await wait(ms);
    reply = await send();
  }
  return reply;
}

/* ── what the visitor reads ───────────────────────────────────────────────── */

export type VoiceProblem = "blocked" | "no-microphone" | "nothing" | "silent" | "busy" | "failed";

export const VOICE_MESSAGES: Record<VoiceProblem | "listening" | "writing" | "check", string> = {
  listening: "I am listening. Speak, then press “I have finished”.",
  writing: "Writing down your question…",
  check: "Is this right? If not, correct it in the box.",
  blocked: "The microphone is switched off for this site. Allow it in your browser, or type your question.",
  "no-microphone": "No microphone was found. Please type your question.",
  nothing: "I found no words in the recording. Play it to hear what the microphone caught, or try again.",
  silent: "No sound came from your microphone. Please check that it is switched on and not muted, then try again.",
  busy: "Many people are asking right now. Please try again in a moment, or type your question.",
  failed: "That did not work. Please try again, or type your question.",
};

/**
 * One small line under a message that went wrong, so a picture of the screen
 * tells where it went wrong. It is shown and sent nowhere.
 */
export function whatWasRecorded({ seconds, level, microphone, status }: {
  seconds: number;
  /** Loudness of the voice in the recording; missing when the browser could not open its own recording. */
  level?: number;
  microphone?: string;
  status?: number;
}): string {
  return [
    `Recorded ${seconds} ${seconds === 1 ? "second" : "seconds"}`,
    level === undefined ? "loudness unknown" : `loudness ${(level * 100).toFixed(level < 0.01 ? 2 : 0)} of 100`,
    ...(microphone ? [`microphone “${microphone}”`] : []),
    ...(status && status !== 200 ? [`answer ${status}`] : []),
  ].join(", ") + ".";
}

/** The reason behind an error of getUserMedia or of the browser's listener. */
export function problemFrom(name: string | undefined): VoiceProblem {
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
    case "not-allowed":
    case "service-not-allowed":
      return "blocked";
    case "NotFoundError":
    case "OverconstrainedError":
    case "audio-capture":
      return "no-microphone";
    case "no-speech":
      return "nothing";
    default:
      return "failed";
  }
}
