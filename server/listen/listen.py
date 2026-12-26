"""listen.py: turns a spoken question into text, on our own server.

    POST /listen     Authorization: Bearer <key>     body: the recording
    -> 200 {"text": "Why do devotees fast on ekadashi?", "heard": "... ekkadshi?", "seconds": 1.2}
       with "silent": true when the recording holds no sound (a microphone that is muted)

    GET /listen/health  -> 200 {"ok": true}

- The speech program is Cohere Transcribe (open, Apache 2.0). It runs here, so
  no sound leaves for another company, and a question costs nothing.
- Any recording a browser makes is accepted (Chrome and Firefox: webm/opus,
  iPhone: mp4/aac); ffmpeg reads it.
- Nothing is kept: no recording and no text is saved or logged.
- One recording is worked on at a time and few may wait, so the database on the
  same server always has room. More than that gets 503 "busy".

Settings (environment): LISTEN_KEY (needed, 24 characters or more), LISTEN_MODEL
(folder of the speech program), LISTEN_PORT (8099), LISTEN_THREADS (3).
"""
import hmac
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

from names import correct

RATE = 16000
MAX_BYTES = 2_000_000
MAX_SECONDS = 35
MAX_WAITING = 3  # being worked on + waiting

busy = threading.Lock()
places = threading.BoundedSemaphore(MAX_WAITING)


class Unreadable(Exception):
    """The body is not a recording that ffmpeg can read."""


def load_program(folder, threads):
    import sherpa_onnx

    return sherpa_onnx.OfflineRecognizer.from_cohere_transcribe(
        encoder=os.path.join(folder, "encoder.int8.onnx"),
        decoder=os.path.join(folder, "decoder.int8.onnx"),
        tokens=os.path.join(folder, "tokens.txt"),
        num_threads=threads,
        language="en",
    )


def read_sound(body):
    """The recording as 16,000 numbers a second. A file, because mp4 cannot always be read from a pipe."""
    with tempfile.NamedTemporaryFile(prefix="listen-") as file:
        file.write(body)
        file.flush()
        done = subprocess.run(
            ["ffmpeg", "-v", "error", "-nostdin", "-protocol_whitelist", "file", "-i", file.name,
             "-map", "0:a:0", "-ac", "1", "-ar", str(RATE), "-t", str(MAX_SECONDS), "-f", "s16le", "pipe:1"],
            capture_output=True, timeout=20, check=False,
        )
    if done.returncode != 0 or len(done.stdout) < 2:
        raise Unreadable()
    return np.frombuffer(done.stdout[: len(done.stdout) // 2 * 2], dtype=np.int16).astype(np.float32) / 32768.0


def is_silent(sound):
    """No sound at all. Speech programs invent words for silence, so they never get it.
    Measured: a question at a loudness of 0.0005 is still read without a mistake, and
    rooms without a voice (fan, hum, hiss) give no words."""
    if len(sound) < RATE * 0.3:
        return True
    parts = sound[: len(sound) // 480 * 480].reshape(-1, 480)
    loudness = np.sqrt((parts ** 2).mean(axis=1))
    return float(np.percentile(loudness, 95)) < 0.0008


def louder(sound):
    """Quiet phones are made as loud as the others."""
    peak = float(np.abs(sound).max())
    return sound * min(0.7 / peak, 12.0) if 0 < peak < 0.35 else sound


def hear(program, sound):
    stream = program.create_stream()
    stream.accept_waveform(RATE, louder(sound))
    with busy:
        program.decode_stream(stream)
    text = re.sub(r"\s+", " ", stream.result.text).strip()
    return text if re.search(r"[A-Za-z]{2}", text) else ""


class Handler(BaseHTTPRequestHandler):
    program = None
    key = ""
    timeout = 30

    def answer(self, status, body):
        data = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.answer(200, {"ok": True}) if self.path == "/listen/health" else self.answer(404, {"code": "path"})

    def do_POST(self):
        self.close_connection = True
        if self.path != "/listen":
            return self.answer(404, {"code": "path"})
        given = self.headers.get("Authorization", "")
        if not hmac.compare_digest(given.encode(), f"Bearer {self.key}".encode()):
            return self.answer(401, {"code": "key"})
        length = self.headers.get("Content-Length", "")
        if not length.isdigit() or int(length) == 0:
            return self.answer(400, {"code": "empty"})
        if int(length) > MAX_BYTES:
            return self.answer(413, {"code": "size"})
        if not places.acquire(blocking=False):
            return self.answer(503, {"code": "busy"})
        try:
            started = time.monotonic()
            sound = read_sound(self.rfile.read(int(length)))
            if is_silent(sound):
                return self.answer(200, {"text": "", "heard": "", "silent": True})
            heard = hear(self.program, sound)
            text, _ = correct(heard)
            self.answer(200, {"text": text, "heard": heard, "seconds": round(time.monotonic() - started, 2)})
        except (Unreadable, subprocess.TimeoutExpired):
            self.answer(400, {"code": "sound"})
        except Exception as error:  # say what kind of error, never what was said
            print("listen: failed:", type(error).__name__, file=sys.stderr, flush=True)
            self.answer(500, {"code": "listen"})
        finally:
            places.release()

    def log_message(self, *_):
        """No log of requests."""


def main():
    key = os.environ.get("LISTEN_KEY", "").strip()
    if len(key) < 24:
        sys.exit("LISTEN_KEY is missing or shorter than 24 characters")
    Handler.key = key
    Handler.program = load_program(os.environ["LISTEN_MODEL"], int(os.environ.get("LISTEN_THREADS", "3")))
    hear(Handler.program, (np.random.default_rng(1).normal(0, 0.05, RATE * 2)).astype(np.float32))  # warm up
    server = ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("LISTEN_PORT", "8099"))), Handler)
    print("listen: ready", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
