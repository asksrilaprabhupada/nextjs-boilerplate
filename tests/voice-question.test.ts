/**
 * voice-question.test.ts — Asking by voice: when to stop, what was heard, and
 * a listener route that keeps nothing and never pretends silence is a question.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/listen/route";
import {
  WAITS_WHEN_BUSY_MS,
  askUntilFree,
  MAX_QUESTION_MS,
  NO_SPEECH_MS,
  QUIET_AFTER_SPEECH_MS,
  SpeechWatch,
  UNMEASURED_MS,
  VOICE_MESSAGES,
  joinHeard,
  listeningLanguage,
  pickRecordingType,
  problemFrom,
  whatWasRecorded,
} from "@/app/lib/32-voice-question";

const feed = (watch: SpeechWatch, level: number, ms: number) => {
  let heard = watch.hear(level, 100);
  for (let t = 100; t < ms && heard === "listening"; t += 100) heard = watch.hear(level, 100);
  return heard;
};

describe("when the visitor has finished speaking", () => {
  it("waits through a short pause and stops after a long one", () => {
    const watch = new SpeechWatch();
    feed(watch, 0.002, 800);
    expect(feed(watch, 0.08, 1_500)).toBe("listening");
    expect(feed(watch, 0.002, QUIET_AFTER_SPEECH_MS - 500)).toBe("listening");
    expect(feed(watch, 0.08, 1_000)).toBe("listening");
    expect(feed(watch, 0.002, QUIET_AFTER_SPEECH_MS)).toBe("finished");
  });

  it("stops when nobody speaks, and leaves it to the speech program to say so", () => {
    const watch = new SpeechWatch();
    expect(feed(watch, 0.003, NO_SPEECH_MS)).toBe("finished");
    expect(watch.hasSpoken).toBe(false);
  });

  it("gives time for a whole question when the sound cannot be measured", () => {
    const watch = new SpeechWatch();
    expect(feed(watch, 0, UNMEASURED_MS - 200)).toBe("listening");
    expect(feed(watch, 0, 200)).toBe("finished");
  });

  it("follows a quiet voice too", () => {
    const watch = new SpeechWatch();
    feed(watch, 0.0008, 500);
    expect(feed(watch, 0.008, 9_000)).toBe("listening");
    expect(feed(watch, 0.0008, QUIET_AFTER_SPEECH_MS)).toBe("finished");
  });

  it("does not learn the room from the zeros of a microphone that wakes up", () => {
    const watch = new SpeechWatch();
    feed(watch, 0, 300);
    feed(watch, 0.02, 1_000);
    expect(watch.hasSpoken).toBe(false);
    feed(watch, 0.08, 2_000);
    expect(feed(watch, 0.02, QUIET_AFTER_SPEECH_MS)).toBe("finished");
  });

  it("does not take the noise of a hall for speech", () => {
    const watch = new SpeechWatch();
    expect(feed(watch, 0.02, 1_000)).toBe("listening");
    feed(watch, 0.12, 1_000);
    expect(feed(watch, 0.02, QUIET_AFTER_SPEECH_MS)).toBe("finished");
  });

  it("ends a very long recording", () => {
    const watch = new SpeechWatch();
    feed(watch, 0.002, 300);
    expect(feed(watch, 0.1, MAX_QUESTION_MS)).toBe("finished");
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
    expect(whatWasRecorded(8_100, 0.031)).toBe("Recorded 8 seconds, loudest moment 3.1 of 100.");
    expect(whatWasRecorded(400, 0, 200)).toBe("Recorded 1 second, loudness could not be measured.");
    expect(whatWasRecorded(5_000, 0.2, 502)).toContain("answer 502");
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
