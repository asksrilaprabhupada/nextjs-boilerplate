r"""Is the visit book well?   KEY=... PASSWORD=... python3 -I check.py          wanted: ALL WELL

It writes one made-up visit with one made-up question, reads it back through the same door as the website, judges it, downloads it,
tries what must be refused, and takes everything it wrote away again. It prints no key, no password and no question of a visitor.

KEY is the website's key, PASSWORD the owner's. Run it on the server, as root (it cleans up with psql); with an address
(https://<address>/<door>/visits) it goes through nginx, as the website does.
"""
import io
import json
import os
import secrets
import subprocess
import sys
import urllib.error
import urllib.request
import zipfile

URL = (sys.argv[1] if len(sys.argv) > 1 else f"http://127.0.0.1:{os.environ.get('VISITS_PORT', '8772')}").rstrip("/")
KEY, PASSWORD = os.environ.get("KEY", ""), os.environ.get("PASSWORD", "")
PSQL = os.environ.get("VISITS_PSQL", "sudo -u postgres psql -d visits").split()
bad = 0


def sql(text):
    return subprocess.run([*PSQL, "-X", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", text], check=True, capture_output=True, text=True).stdout.strip()


def ask(function, body, key=KEY, token="", method="POST"):
    data = body if isinstance(body, bytes) else json.dumps(body).encode()
    request = urllib.request.Request(f"{URL}/{function}", data if method == "POST" else None, method=method,
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}", "X-Review": token})
    try:
        with urllib.request.urlopen(request, timeout=30) as reply:
            raw, status = reply.read(), reply.status
    except urllib.error.HTTPError as error:
        raw, status = error.read(), error.code
    try:
        return status, json.loads(raw)
    except ValueError:
        return status, raw


def check(name, right, more=""):
    global bad
    bad += not right
    print("ok   " if right else "WRONG", name, "" if right else more)


if not KEY or not PASSWORD:
    sys.exit("KEY or PASSWORD is missing")
one = f"check-{secrets.token_hex(8)}"
visitor = {"who": f"192.0.2.7|{one}", "country": "DE", "device": "Phone · Android", "own": False}
passage = {"type": "verse", "label": f"A made-up verse {one}", "reference": "BG 0.0", "text": "ā ṛ ṣ ṁ “quoted” \\ \n two lines", "purport": None, "rerankScore": 0.9123456789, "alsoAppearsIn": 0}
his = {"query": one, "passages": [passage, {**passage, "label": f"Another {one}", "rerankScore": None}], "additional": [{"type": "letter", "label": f"A letter {one}", "snippet": "…", "rerankScore": 0.1}],
       "additionalCount": 1, "degraded": False, "requestId": one}
theirs = {"query": one, "passages": [{"id": one, "acharya": "Nobody", "place": {"before": "", "title": "Nothing", "after": " 1"}, "parts": []}], "filters": {"by": [], "volumes": 0}, "degraded": True}

check("alive", ask("health", {}, method="GET") == (200, {"ok": True}))
check("no key: refused", ask("save", {}, key="")[0] == 401)
check("wrong key: refused", ask("overview", {}, key="lib_wrong")[0] == 401)
try:
    status, reply = ask("sign-in", {"password": PASSWORD})
    check("the password opens the review page", status == 200, status)
    token = reply.get("token", "")
    check("a wrong password: refused", ask("sign-in", {"password": "lotus lotus lotus lotus 1"})[0] == 403)
    for function in ("overview", "questions", "one", "judge", "download"):
        check(f"{function} without signing in: refused", ask(function, {"id": one})[0] == 403)
    check("another function: refused", ask("tidy", {"months": 1}, token=token)[0] == 404)
    check("an unknown record: refused", ask("save", {**visitor, "what": "other"})[0] == 400)

    seen = {**visitor, "what": "act", "id": one, "shelf": "prabhupada", "act": "seen"}
    check("a page is kept", ask("save", {**visitor, "what": "page", "page": f"/{one}", "came_from": "example.org"})[0] == 200)
    check("the browser may be first", ask("save", seen)[0] == 200)
    question = {**visitor, "what": "answer", "id": one, "words": f"  {one}?", "corrected": None, "topics": [{"name": one, "side": "practice"}], "filters": None, "ms": 1234}
    check("his answer is kept", ask("save", {**question, "shelf": "prabhupada", "state": "ok", "answer": his})[0] == 200)
    check("their answer is kept", ask("save", {**question, "shelf": "acharyas", "state": "missing", "answer": theirs})[0] == 200)
    check("a second record of the same answer changes nothing", ask("save", {**question, "shelf": "prabhupada", "state": "failed", "answer": None})[0] == 200)
    check("a passage opened", ask("save", {**seen, "act": "open", "nr": 2})[0] == 200)

    status, found = ask("one", {"id": one}, token=token)
    check("the exact answers come back", status == 200 and found["exact"] == {"prabhupada": his, "acharyas": theirs}, found)
    check("with the question as typed", found["words"] == f"  {one}?" and found["answers"]["prabhupada"]["state"] == "ok" and len(found["acts"]) == 2)
    check("the judgement is kept", ask("judge", {"id": one, "shelf": "prabhupada", "mark": "partly", "note": "a note", "unfit": [2, 1, 2]}, token=token)[0] == 200)
    status, rows = ask("questions", {"days": 1, "find": one, "only": "partly"}, token=token)
    check("the list finds it", status == 200 and [r["id"] for r in rows["rows"]] == [one] and rows["rows"][0]["answers"]["prabhupada"]["unfit"] == [1, 2], rows)
    check("and leaves it out where it does not belong", ask("questions", {"find": one, "only": "open"}, token=token)[1] == {"rows": [], "more": False})
    status, numbers = ask("overview", {"days": 7, "mine": True}, token=token)
    check("the overview counts it", status == 200 and numbers["totals"]["questions"] >= 1 and len(numbers["days"]) == 7 and sum(numbers["hours"]) >= 1, numbers)
    status, file = ask("download", {"days": 1}, token=token)
    check("the Excel file has it", status == 200 and one in zipfile.ZipFile(io.BytesIO(file)).read("xl/worksheets/sheet1.xml").decode())
    check("signing out", ask("sign-out", {}, token=token)[0] == 200 and ask("overview", {}, token=token)[0] == 403)
finally:
    try:
        sql(f"""delete from visits.visit where id in (select visit from visits.page where page = '/{one}'); delete from visits.question where id = '{one}';
                delete from visits.act where question = '{one}'; delete from visits.piece where body::text like '%{one}%' or body = '{{"by": [], "volumes": 0}}'""")
        check("everything made up is gone", sql(f"select count(*) from visits.piece where body::text like '%{one}%'") == "0")
        check("the login cannot read a table", sql("select has_table_privilege('website_visits', 'visits.question', 'select, insert, update, delete')") == "f")
    except (OSError, subprocess.CalledProcessError) as error:
        check("cleaning up", False, f"{type(error).__name__}: take away the question '{one}' by hand")
print("ALL WELL" if not bad else f"{bad} WRONG")
sys.exit(bool(bad))
