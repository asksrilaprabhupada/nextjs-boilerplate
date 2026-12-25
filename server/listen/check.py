"""check.py: is the listener well, and how fast is it on this machine?

    LISTEN_KEY=... python3 check.py                               the service itself
    LISTEN_KEY=... python3 check.py https://<address>/listen      through the door
    LISTEN_KEY=... python3 check.py --keep 60                     keeps it busy for 60 seconds,
                                                                  to time the library's searches meanwhile

Asks ten recorded questions one after another, then three at once, and a wrong
key. The voices are computer voices; half of the files are what Chrome records
(webm), half what an iPhone records (m4a). All ten were heard rightly on the
machine this was made on, so a difference here points to the installation, not
to the program. Needs only Python itself.
"""
import json
import os
import re
import statistics
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).parent / "check"
WANTED_SECONDS = 2.5


def ask(address, key, body, kind="audio/webm"):
    """-> (status, text, seconds)"""
    request = urllib.request.Request(address, data=body, method="POST", headers={
        "Authorization": f"Bearer {key}", "Content-Type": kind})
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=60) as reply:
            return reply.status, json.load(reply)["text"], time.monotonic() - started
    except urllib.error.HTTPError as error:
        return error.code, "", time.monotonic() - started


def plain(text):
    return re.sub(r"[^a-z ]", "", text.lower())


def main():
    arguments = sys.argv[1:]
    keep = 0
    if "--keep" in arguments:
        at = arguments.index("--keep")
        keep = int(arguments[at + 1])
        del arguments[at:at + 2]
    address = arguments[0] if arguments else "http://127.0.0.1:8099/listen"
    key = os.environ["LISTEN_KEY"]
    questions = [line.split("\t") for line in (HERE / "questions.txt").read_text().splitlines()]
    sounds = [((HERE / name).read_bytes(), "audio/webm" if name.endswith("webm") else "audio/mp4", said)
              for name, said in questions]

    if keep:
        end, times = time.monotonic() + keep, []

        def visitor(number):
            while time.monotonic() < end:
                body, kind, _ = sounds[number % len(sounds)]
                status, _, seconds = ask(address, key, body, kind)
                times.append(seconds) if status == 200 else time.sleep(0.2)
                number += 3

        with ThreadPoolExecutor(3) as visitors:
            list(visitors.map(visitor, range(3)))
        print(f"kept busy for {keep} s: {len(times)} questions, middle {statistics.median(times):.2f} s")
        return 0

    good, times = 0, []
    for body, kind, said in sounds:
        status, text, seconds = ask(address, key, body, kind)
        right = status == 200 and plain(text) == plain(said)
        good += right
        times.append(seconds)
        print(f"{'right    ' if right else 'DIFFERENT'} {seconds:5.2f} s  {status}  {text}")
        if not right:
            print(f"          said:       {said}")
    with ThreadPoolExecutor(3) as visitors:
        together = list(visitors.map(lambda sound: ask(address, key, sound[0], sound[1]), sounds[:3]))
    wrong_key = ask(address, "x" * 32, sounds[0][0])[0]

    print(f"\n{good} of {len(sounds)} right; middle {statistics.median(times):.2f} s, slowest {max(times):.2f} s")
    print(f"three at once: {', '.join(f'{status} in {seconds:.2f} s' for status, _, seconds in together)}")
    print(f"wrong key: {wrong_key} (401 wanted)")
    well = (good == len(sounds) and max(times) < WANTED_SECONDS and wrong_key == 401
            and all(status == 200 for status, _, _ in together))
    print("ALL WELL" if well else "NOT WELL: see above")
    return 0 if well else 1


if __name__ == "__main__":
    sys.exit(main())
