# The listener: spoken questions become text on our own server

A visitor presses the microphone, speaks, and the text stands in the search box.
The page records the sound, `/api/listen` passes it to this small program on the
library's server, and the text comes back. Nothing is kept: no recording, no text.

| File | What it is |
| --- | --- |
| `listen.py` | the service: `POST /listen`, `GET /listen/health` |
| `names.py`, `names.txt` | puts Sanskrit names right that were written by ear |
| `make_names.py` | makes `names.txt` from the library's own text |
| `listen.service` | keeps it running, after the database and within firm limits |
| `model.sha256` | check sums of the speech program |
| `check.py`, `check/` | ten recorded questions: is it well, and how fast? |

The speech program is Cohere Transcribe (March 2026, 2 billion numbers, int8),
Apache 2.0, run by sherpa-onnx on the processor. No graphics card is needed.

## Why this one (tests of 24 December 2026)

149 recordings: 60 questions with Sanskrit names (computer voices, half of them
Hindi voices), 49 sentences of Śrīla Prabhupāda's lectures 1972 to 1976, and 40
clips of Indian lecturers (NPTEL). Word errors in percent, lower is better.
"Names" is the share of 130 Sanskrit names written exactly right, before and
after `names.py`.

| Program | Questions | Lectures | Indian lecturers | Names | with `names.py` |
| --- | --- | --- | --- | --- | --- |
| **Cohere Transcribe** | **11.9** | 6.5 | 15.5 | 72% | **84%** |
| Whisper large v3 turbo | 13.4 | 4.8 | 22.6 | 73% | 81% |
| Parakeet TDT 0.6B v2 | 14.4 | 8.7 | 14.1 | 62% | 75% |
| Whisper small.en | 16.2 | 11.0 | not run | 63% | 73% |
| Moonshine base | 18.5 | 23.8 | 32.3 | 56% | not run |
| Whisper base.en | 21.1 | 19.2 | 15.4 | 46% | 54% |
| Qwen3-ASR 0.6B | 25.9 | 15.8 | not run | 42% | not run |

With `names.py` Cohere Transcribe makes 7.3% word errors on the questions.
Time for 8 seconds of speech on a 4-core Xeon: 0.9 s with 4 threads, 1.2 s with
2; memory 3.5 GB.

On our own server (installed 25 December 2026, 2 threads): ten of ten check
questions right, 1.06 s in the middle and 1.60 s at most; through the door 1.18
and 1.34 s; three at once within 3 s. The program holds 3.4 GB, 11 GB stay
free. The library's searches were as fast as before while the listener was kept
busy for 50 seconds. After a restart of the service it is ready in 9 seconds.

Limits of the test: no real visitors with real phones, the question voices are
artificial, and the common Sanskrit words in `make_names.py` were written by
hand by the person who also wrote the test questions.

Newer and not tested: Cohere Transcribe 2.0 Nano (7 December 2026, 450 million
numbers, Apache 2.0). It should be about four times lighter; try it when
sherpa-onnx offers it.

## Setting it up

The owner said yes on 25 December 2026. Python 3.12, 3.13 and 3.14 all have the
packages ready made.

First look: `free -m` must show at least 6 GB available, and `df -h` 8 GB free.
If not, stop.

```bash
apt install -y ffmpeg python3-venv bzip2
useradd --system --home /opt/listen --shell /usr/sbin/nologin listen
mkdir -p /opt/listen && cd /opt/listen          # copy the files of this folder here
python3 -m venv venv && venv/bin/pip install -r requirements.txt
curl -L https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-cohere-transcribe-14-lang-int8-2026-04-01.tar.bz2 | tar xj
mv sherpa-onnx-cohere-transcribe-* model && (cd model && sha256sum -c ../model.sha256)

# /etc/listen.env, readable by root only. The key is the library door's own key.
#   LISTEN_KEY=...      LISTEN_MODEL=/opt/listen/model      LISTEN_THREADS=2
cp listen.service /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now listen
# It is ready when this answers; loading takes up to two minutes the first time.
curl -s http://127.0.0.1:8099/listen/health
```

In nginx, inside the library door's `server` block (`<door>` is the path of
LIBRARY_API_URL). On our server these two stand in a file of their own,
`/etc/nginx/library-door.d/listen.conf`, with the door's limit of 20 calls a second:

```nginx
# The key is passed on: the listener checks it itself.
location = /<door>/listen {
    client_max_body_size 2m;
    client_body_buffer_size 2m;     # the recording never touches the disk here
    proxy_read_timeout 30s;
    proxy_set_header Authorization $http_authorization;
    proxy_pass http://127.0.0.1:8099/listen;
}
location = /<door>/listen/health {
    proxy_pass http://127.0.0.1:8099/listen/health;
}
```

The website needs no new setting. It asks `/listen/health` and changes over to
this listener by itself; until then the browser's own listener does the work.

Then check it, first on the server itself, then through the door:

```bash
LISTEN_KEY=... python3 check.py                                # wanted: ALL WELL
LISTEN_KEY=... python3 check.py https://<address>/<door>/listen
```

`ALL WELL` means: ten of ten questions heard rightly, each in under 2.5 seconds,
three at once all answered, and a wrong key refused. Last, the library itself:
time its searches at rest, then again while `check.py --keep 60` keeps the
listener busy. If a search that took less than a second now takes more than
two, set `LISTEN_THREADS=1` and measure again.

A new key for the library door must also go into `/etc/listen.env`, followed by
`systemctl restart listen`.

To close it for the internet only: take away `listen.conf` and reload nginx. To
remove it: also `systemctl disable --now listen` and delete `/opt/listen` and
`/etc/listen.env`. The website goes back to the browser's listener.
