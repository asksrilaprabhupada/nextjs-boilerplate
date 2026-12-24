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
2; memory 3.5 GB. **Not measured on our own server yet.**

Limits of the test: no real visitors with real phones, the question voices are
artificial, and the common Sanskrit words in `make_names.py` were written by
hand by the person who also wrote the test questions.

Newer and not tested: Cohere Transcribe 2.0 Nano (7 December 2026, 450 million
numbers, Apache 2.0). It should be about four times lighter; try it when
sherpa-onnx offers it.

## Setting it up (only after a yes from the owner)

First look: `free -m` must show at least 6 GB available, and `df -h` 8 GB free.
If not, stop.

```bash
apt install -y ffmpeg python3-venv
useradd --system --home /opt/listen --shell /usr/sbin/nologin listen
mkdir -p /opt/listen && cd /opt/listen          # copy the files of this folder here
python3 -m venv venv && venv/bin/pip install -r requirements.txt
curl -L https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-cohere-transcribe-14-lang-int8-2026-04-01.tar.bz2 | tar xj
mv sherpa-onnx-cohere-transcribe-* model && (cd model && sha256sum -c ../model.sha256)

# /etc/listen.env, readable by root only. The key is the library door's own key.
#   LISTEN_KEY=...      LISTEN_MODEL=/opt/listen/model      LISTEN_THREADS=2
cp listen.service /etc/systemd/system/ && systemctl daemon-reload && systemctl enable --now listen
```

In nginx, inside the library door's `server` block, before its own `location`
(`<door>` is the path of LIBRARY_API_URL):

```nginx
location = /<door>/listen {
    client_max_body_size 2m;
    proxy_read_timeout 30s;
    proxy_pass http://127.0.0.1:8099/listen;
}
location = /<door>/listen/health {
    proxy_pass http://127.0.0.1:8099/listen/health;
}
```

The website needs no new setting. It asks `/listen/health` and changes over to
this listener by itself; until then the browser's own listener does the work.

Then measure: ten recordings one after another (wanted: under 2.5 s each), and
the library's searches while three recordings are being written down.

To remove it: `systemctl disable --now listen`, take out the two `location`
blocks, delete `/opt/listen`. The website goes back to the browser's listener.
