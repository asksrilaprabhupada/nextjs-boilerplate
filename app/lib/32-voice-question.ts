/**
 * 32-voice-question.ts — The rules for asking by voice (no browser, no React)
 *
 * What the microphone button needs to decide, kept apart from the recording so
 * it can be tested: which kind of recording this browser can make, when the
 * visitor has finished speaking, what to say when something goes wrong, and
 * which language to ask the browser's own listener for.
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

/* ── when the visitor has finished ─────────────────────────────────────────── */

/** Quiet this long after speech ends the recording. Long enough to look for a word. */
export const QUIET_AFTER_SPEECH_MS = 2_000;
/** No speech noticed: stop here, and let the speech program listen to what there is. */
export const NO_SPEECH_MS = 8_000;
/** The page cannot measure the sound at all: leave time for a whole question. */
export const UNMEASURED_MS = 15_000;
const LOWEST_SPEECH_LEVEL = 0.006;
const SPEECH_ABOVE_ROOM = 2.5;
/** Below this the meter gave nothing. A real microphone always hisses a little. */
const NO_SOUND_LEVEL = 0.00001;

export type Heard = "listening" | "finished";

/**
 * Follows the loudness of the microphone, only to know when to stop. The room's
 * own noise is learnt from the quietest moments, so a fan or a temple hall does
 * not count as speech. It never decides that nothing was said: it is a rough
 * measure, on some devices it measures nothing, and only the speech program
 * hears words.
 */
export class SpeechWatch {
  private room = Number.POSITIVE_INFINITY;
  private spokenMs = 0;
  private quietMs = 0;
  /** How long the recording is. */
  totalMs = 0;
  /** The loudest moment, 0 to 1. */
  loudest = 0;

  /** @param level loudness (root mean square, 0 to 1) of the last `ms` milliseconds */
  hear(level: number, ms: number): Heard {
    this.totalMs += ms;
    this.loudest = Math.max(this.loudest, level);
    // A microphone that is still waking up gives zeros; they are not the room.
    if (level > NO_SOUND_LEVEL) this.room = Math.min(this.room * 1.002, Math.max(level, 0.0005));
    const speaking = level > Math.max(LOWEST_SPEECH_LEVEL, this.room * SPEECH_ABOVE_ROOM);
    if (speaking) {
      this.spokenMs += ms;
      this.quietMs = 0;
    } else {
      this.quietMs += ms;
    }
    if (this.totalMs >= MAX_QUESTION_MS) return "finished";
    if (this.hasSpoken) return this.quietMs >= QUIET_AFTER_SPEECH_MS ? "finished" : "listening";
    return this.totalMs >= (this.loudest > NO_SOUND_LEVEL ? NO_SPEECH_MS : UNMEASURED_MS) ? "finished" : "listening";
  }

  get hasSpoken(): boolean {
    return this.spokenMs >= 250;
  }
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
  listening: "Listening. Speak your question.",
  writing: "Writing down your question…",
  check: "Is this right? If not, correct it in the box.",
  blocked: "The microphone is switched off for this site. Allow it in your browser, or type your question.",
  "no-microphone": "No microphone was found. Please type your question.",
  nothing: "I could not hear you. Please try again, a little closer to the microphone.",
  silent: "No sound came from your microphone. Please check that it is switched on and not muted, then try again.",
  busy: "Many people are asking right now. Please try again in a moment, or type your question.",
  failed: "That did not work. Please try again, or type your question.",
};

/**
 * One small line under a message that went wrong, so a picture of the screen
 * tells where it went wrong. It is shown and sent nowhere.
 */
export function whatWasRecorded(ms: number, loudest: number, status?: number): string {
  const seconds = Math.max(1, Math.round(ms / 1_000));
  const sound = loudest > NO_SOUND_LEVEL ? `loudest moment ${(loudest * 100).toFixed(1)} of 100` : "loudness could not be measured";
  return `Recorded ${seconds} ${seconds === 1 ? "second" : "seconds"}, ${sound}${status && status !== 200 ? `, answer ${status}` : ""}.`;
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
