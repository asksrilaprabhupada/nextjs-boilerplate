/**
 * voice-question.test.ts — Asking by voice: the recording made ready, what was heard, and
 * a listener route that keeps nothing and never pretends silence is a question.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/listen/route";
import {
  LISTENER_RATE,
  MAX_QUESTION_MS,
  MAX_RECORDING_BYTES,
  NO_SOUND_LEVEL,
  PLAIN_MICROPHONE,
  VOICE_MESSAGES,
  WAITS_WHEN_BUSY_MS,
  askUntilFree,
  barHeight,
  clock,
  joinHeard,
  listeningLanguage,
  madeReady,
  pickRecordingType,
  problemFrom,
  wavFile,
  whatWasRecorded,
} from "@/app/lib/32-voice-question";

/** A made-up recording: pieces of [seconds, loudness]. */
const made = (...pieces: [number, number][]) =>
  Float32Array.from(pieces.flatMap(([seconds, level]) =>
    Array.from({ length: Math.round(seconds * LISTENER_RATE) }, (_, i) => Math.SQRT2 * level * Math.sin(i * 0.3))));
const loudness = (sound: Float32Array) => Math.sqrt(sound.reduce((sum, v) => sum + v * v, 0) / sound.length);

describe("the finished recording, made ready for the speech program", () => {
  it("brings a quiet and a loud voice to the same loudness", () => {
    for (const level of [0.001, 0.01, 0.1, 0.4]) {
      const ready = madeReady(made([2, level]));
      expect(ready.level).toBeCloseTo(level, 2);
      expect(loudness(ready.sound)).toBeCloseTo(0.1, 2);
    }
  });

  it("does not take the tap on the button for the voice", () => {
    const ready = madeReady(made([1, 0.0005], [2, 0.004], [1, 0.0005], [0.06, 0.2]));
    expect(ready.level).toBeCloseTo(0.004, 3);
  });

  it("does not spoil one short word in a long quiet recording", () => {
    const ready = madeReady(made([5, 0.0005], [0.4, 0.05], [10, 0.0005]));
    expect(ready.level).toBeCloseTo(0.05, 2);
    expect(Math.max(...ready.sound)).toBeLessThan(0.5);
  });

  it("takes away the long quiet around the voice and keeps half a second", () => {
    const ready = madeReady(made([4, 0.0005], [2, 0.05], [1, 0.0005], [1, 0.05], [9, 0.0005]));
    expect(ready.sound.length / LISTENER_RATE).toBeCloseTo(5, 1);
  });

  it("finds no sound only where there is none", () => {
    expect(madeReady(made([3, 0])).level).toBeLessThan(NO_SOUND_LEVEL);
    expect(madeReady(new Float32Array(0)).level).toBeLessThan(NO_SOUND_LEVEL);
    expect(madeReady(made([3, 0.0005])).level).toBeGreaterThan(NO_SOUND_LEVEL);
  });

  it("writes a WAV file every program can read, small enough for the longest question", () => {
    const file = Buffer.from(wavFile(Float32Array.from([0, 1, -1])));
    expect(file.toString("latin1", 0, 4) + file.toString("latin1", 8, 16)).toBe("RIFFWAVEfmt ");
    expect([file.readUInt32LE(24), file.readUInt32LE(40), file.readInt16LE(46), file.readInt16LE(48)]).toEqual([16_000, 6, 32_767, -32_767]);
    expect(44 + (MAX_QUESTION_MS / 1_000) * LISTENER_RATE * 2).toBeLessThan(MAX_RECORDING_BYTES);
  });
});

describe("while the visitor speaks", () => {
  it("shows a quiet voice too, and nothing for no sound", () => {
    expect(barHeight(0)).toBe(0);
    expect(barHeight(0.01)).toBeGreaterThan(0.3);
    expect(barHeight(0.05)).toBeGreaterThan(barHeight(0.01));
    expect(barHeight(1)).toBe(1);
    expect(clock(7)).toBe("0:07");
  });

  it("asks for no echo cancellation: it makes the voice quiet on some devices", () => {
    expect(PLAIN_MICROPHONE.echoCancellation).toBe(false);
  });
});

describe("the browser's own listener", () => {
  it("does not repeat words when every result holds the whole sentence so far", () => {
    expect(joinHeard(["why", "why do", "why do we chant"])).toBe("why do we chant");
    expect(joinHeard(["why do we", " chant japa"])).toBe("why do we chant japa");
    expect(joinHeard(["", " "])).toBe("");
  });

  it("listens for the visitor's own English, else for Indian English", () => {
    expect(listeningLanguage("en-GB")).toBe("en-GB");
    expect(listeningLanguage("de-DE")).toBe("en-IN");
    expect(listeningLanguage(undefined)).toBe("en-IN");
  });
});

describe("recording and problems", () => {
  it("records mp4 where webm is not possible (iPhone)", () => {
    expect(pickRecordingType(() => true)).toBe("audio/webm;codecs=opus");
    expect(pickRecordingType((t) => t === "audio/mp4")).toBe("audio/mp4");
    expect(pickRecordingType(() => false)).toBe("");
  });

  it("has a plain sentence for every problem", () => {
    for (const name of ["NotAllowedError", "not-allowed", "NotFoundError", "no-speech", "network", undefined]) {
      expect(VOICE_MESSAGES[problemFrom(name)].length).toBeGreaterThan(20);
    }
    expect(problemFrom("NotAllowedError")).toBe("blocked");
  });

  it("tells in one line what was recorded", () => {
    expect(whatWasRecorded({ seconds: 8, level: 0.031, microphone: "Headset" }))
      .toBe("Recorded 8 seconds, loudness 3 of 100, microphone “Headset”.");
    expect(whatWasRecorded({ seconds: 1, level: 0.0004, status: 200 })).toBe("Recorded 1 second, loudness 0.04 of 100.");
    expect(whatWasRecorded({ seconds: 5, status: 502 })).toBe("Recorded 5 seconds, loudness unknown, answer 502.");
  });
});

describe("/api/listen", () => {
  const post = (body: BodyInit, headers: Record<string, string> = { "content-type": "audio/webm" }) =>
    POST(new NextRequest("http://localhost/api/listen", { method: "POST", body, headers }));
  const settings = () => {
    vi.stubEnv("LIBRARY_API_URL", "https://library.example/door");
    vi.stubEnv("LIBRARY_API_KEY", "secret");
  };

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("passes the recording to our own server with the key and returns the text", async () => {
    settings();
    const call = vi.fn(async () => Response.json({ text: " Why do devotees fast on ekadashi? ", heard: "x" }));
    vi.stubGlobal("fetch", call);
    const reply = await post(new Uint8Array([1, 2, 3]));
    expect(await reply.json()).toEqual({ text: "Why do devotees fast on ekadashi?" });
    const [url, init] = call.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://library.example/door/listen");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret");
    expect(reply.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses other websites, other files and recordings that are too large", async () => {
    settings();
    const call = vi.fn();
    vi.stubGlobal("fetch", call);
    expect((await post("x", { "content-type": "audio/webm", "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post("x", { "content-type": "text/plain" })).status).toBe(415);
    expect((await post(new Uint8Array(1_500_001))).status).toBe(413);
    expect((await post("")).status).toBe(400);
    expect(call).not.toHaveBeenCalled();
  });

  it("tells a busy listener (503) from a missing one (502), and logs no words", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("LIBRARY_API_URL", "");
    expect((await post("x")).status).toBe(502);
    settings();
    for (const [theirs, ours] of [[503, 503], [429, 503], [401, 502], [500, 502], [502, 502]]) {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: theirs })));
      expect((await post("x")).status).toBe(ours);
    }
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect((await post("x")).status).toBe(502);
    expect(log.mock.calls.flat().join(" ")).not.toContain("secret");
  });

  it("tells the page whether our own listener is there", async () => {
    settings();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true })));
    expect(await (await GET()).json()).toEqual({ ready: true });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    const no = await GET();
    expect(await no.json()).toEqual({ ready: false });
    // One slow answer must not stand for everybody who comes after.
    expect(no.headers.get("cache-control")).toBe("no-store");
  });

  it("says when the recording held no sound at all", async () => {
    settings();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ text: "", heard: "", silent: true })));
    expect(await (await post("x")).json()).toEqual({ text: "", silent: true });
  });
});

describe("a listener that is busy", () => {
  const answers = (...statuses: number[]) => {
    const waited: number[] = [];
    let asked = 0;
    return {
      waited,
      asked: () => asked,
      send: async () => ({ status: statuses[Math.min(asked++, statuses.length - 1)] }),
      wait: async (ms: number) => void waited.push(ms),
    };
  };

  it("is asked again after a short wait, without bothering the visitor", async () => {
    const door = answers(503, 200);
    expect((await askUntilFree(door.send, door.wait)).status).toBe(200);
    expect(door.waited).toEqual([WAITS_WHEN_BUSY_MS[0]]);
  });

  it("is not asked for ever", async () => {
    const door = answers(503);
    expect((await askUntilFree(door.send, door.wait)).status).toBe(503);
    expect(door.asked()).toBe(WAITS_WHEN_BUSY_MS.length + 1);
  });

  it("is asked once when the answer is final", async () => {
    for (const status of [200, 400, 413, 502]) {
      const door = answers(status);
      expect((await askUntilFree(door.send, door.wait)).status).toBe(status);
      expect(door.asked()).toBe(1);
    }
  });
});
