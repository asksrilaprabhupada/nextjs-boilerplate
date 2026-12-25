r"""The visit book: keeps what the website tells it, and shows it to the owner. A small program on our own server.

    python3 -I /opt/website-visits/visits.py                 started by systemd (server_visits.sh), as the user website_visits
    python3 -I /opt/website-visits/visits.py new-password    makes a new password for the review page and prints it once

- It listens only inside the server (127.0.0.1:8772). nginx stands in front, with https, beside the library's door.
- First lock: every request needs the website's key (Authorization: Bearer <key>), the same as for the library.
  With it alone the website can WRITE: a visit, a question with its exact answer, what was done with an answer.
- Second lock: READING also needs somebody signed in with the owner's password (X-Review: <token>). Only a scrypt hash of the
  password and the sha256 of each token are kept.
- It uses the database `visits` and nothing else. The books are in another database, which its login cannot read or change.
- The visitor's internet address comes in, is mixed with a secret of the day, and is forgotten: no log, no table and no file
  ever holds it. The secret lives in /run (memory, not disk) and is replaced every night, so yesterday's marks lead nowhere.
- No question is written into any log: only the function, the answer's number and the time.
Uses only what is on the server already: Python and libpq, the library that psql itself uses.
"""
import base64
import ctypes
import hashlib
import hmac
import io
import json
import os
import queue
import re
import secrets
import sys
import threading
import time
import zipfile
from collections import deque
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

PORT = int(os.environ.get("VISITS_PORT", "8772"))
DATABASE = os.environ.get("VISITS_DATABASE", "dbname=visits")
KEYS = Path(os.environ.get("CREDENTIALS_DIRECTORY", "/etc/library-door")) / os.environ.get("VISITS_KEY_FILE", "key.sha256")
PASSWORD = Path(os.environ.get("VISITS_PASSWORD_FILE", "/etc/website-visits/password"))
SECRET = Path(os.environ.get("RUNTIME_DIRECTORY", "/run/website-visits")) / "secret-of-the-day"
KEEP_MONTHS = int(os.environ.get("VISITS_KEEP_MONTHS", "12"))
MOST_GB = float(os.environ.get("VISITS_MOST_GB", "20"))

MOST_BYTES, LINES = 4 * 1024 * 1024, 4
READ = {"overview", "questions", "one", "judge", "download"}
WRONG_PASSWORDS, IN_SECONDS = 10, 600
GERMANY = ZoneInfo("Europe/Berlin")

pq = ctypes.CDLL("libpq.so.5")
P, S, I = ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int
for name, gives, gets in (("PQconnectdb", P, [S]), ("PQstatus", I, [P]), ("PQfinish", None, [P]), ("PQexecParams", P, [P, S, I, P, ctypes.POINTER(S), P, P, I]),
                          ("PQresultStatus", I, [P]), ("PQgetisnull", I, [P, I, I]), ("PQgetvalue", S, [P, I, I]), ("PQresultErrorField", S, [P, I]), ("PQclear", None, [P])):
    f = getattr(pq, name)
    f.restype, f.argtypes = gives, gets
TUPLES_OK, SQLSTATE = 2, ord("C")


class Refused(Exception):
    """The database said no. Holds only its five-letter code, never the words of a question."""


class Database:
    """A few open lines to the database, each used by one request at a time."""

    def __init__(self, lines):
        self.lines = queue.LifoQueue()
        for _ in range(lines):
            self.lines.put(None)

    def call(self, function, question):
        """visits.<function>(jsonb) returns jsonb. The names come from this file only. Gives the JSON as bytes."""
        try:
            line = self.lines.get(timeout=5)
        except queue.Empty:
            raise Refused("busy") from None
        try:
            for last in (False, True):
                if line is None:
                    line = pq.PQconnectdb(f"{DATABASE} client_encoding=UTF8 application_name=website-visits connect_timeout=5".encode())
                if pq.PQstatus(line) == 0:
                    result = pq.PQexecParams(line, f"select visits.{function}($1::jsonb)::text".encode(), 1, None, (S * 1)(json.dumps(question).encode()), None, None, 0)
                    try:
                        if pq.PQresultStatus(result) == TUPLES_OK:
                            return b"null" if pq.PQgetisnull(result, 0, 0) else pq.PQgetvalue(result, 0, 0)
                        code = (pq.PQresultErrorField(result, SQLSTATE) or b"").decode()
                    finally:
                        pq.PQclear(result)
                    if pq.PQstatus(line) == 0:
                        raise Refused(code or "unknown")
                pq.PQfinish(line)       # the line is broken (the database was started again): once more with a new one
                line = None
                if last:
                    raise Refused("no connection")
        finally:
            self.lines.put(line)


class DayMark:
    """Turns "address + browser" into a mark that holds for one visitor and one day only."""

    def __init__(self):
        self.lock, self.day, self.secret = threading.Lock(), "", b""

    def of(self, visitor):
        today = datetime.now(GERMANY).date().isoformat()
        with self.lock:
            if self.day != today:
                self.day, self.secret = today, self.read(today)
            secret = self.secret
        return hmac.new(secret, visitor.encode("utf-8", "replace"), hashlib.sha256).hexdigest()[:24]

    @staticmethod
    def read(today):
        """The secret outlives a restart of this program, but not the day and not a restart of the server."""
        try:
            day, secret = SECRET.read_text().split()
            if day == today:
                return bytes.fromhex(secret)
        except (OSError, ValueError):
            pass
        secret = secrets.token_bytes(32)
        try:
            SECRET.write_text(f"{today} {secret.hex()}")
        except OSError:
            pass                        # kept in memory only
        return secret


# ---- the password

WORDS = """amber apple arrow autumn bamboo banana basil beach berry blossom boat branch breeze bridge bright brook butter candle canyon carrot castle cedar
cherry circle clear cloud clover coast copper coral cotton cradle creek crystal daisy dance dawn deer dolphin dove dream eagle early earth east
elder ember emerald evening falcon family feather fern field finger flame flower flute forest fountain fresh friend frost fruit garden garland gentle ginger
glass golden grain grape grass green hammer happy harbor harvest hazel heart hello hill honey horizon horse house island ivory jasmine jewel
jungle kettle kind kitchen kite ladder lake lamp lantern leaf lemon light lily lime linen lotus lucky lunar maple marble meadow melon mild
mango milk mint mirror mist moon morning mountain music nectar nest noble north nutmeg oak ocean olive onion open orange orchard otter
paint palm paper parrot path peach peacock pearl pebble pepper piano pillow pine planet plum pocket pond potato powder pumpkin purple quiet quilt
rabbit rain raven ribbon rice river robin rocket rose round saffron sail salt sand sandal school season seed shade shell shore silk
silver simple singer sky slow small smile snow soft song south sparrow spice spring square star steam stone story stream street sugar
summer sun sunny swan sweet table temple thread thunder tiger tower train travel tree tulip turtle umbrella valley velvet village violet walnut
warm water wave west wheat willow window winter wisdom wonder yellow yogurt""".split()


def scrypt(password, salt):
    tidy = " ".join(re.findall(r"[a-z0-9]+", password.lower()))      # "Lotus River-Temple 42" is the same as "lotus river temple 42"
    return hashlib.scrypt(tidy.encode(), salt=salt, n=2 ** 14, r=8, p=1, dklen=32)


def new_password():
    """Four plain words and a number: easy to type on a phone. With ten tries in ten minutes nobody guesses it."""
    password = " ".join([*(secrets.choice(WORDS) for _ in range(4)), str(secrets.randbelow(90) + 10)])
    salt = secrets.token_bytes(16)
    PASSWORD.write_text(f"{salt.hex()} {scrypt(password, salt).hex()}\n")
    return password


class Guard:
    """Lets the owner in, and nobody who tries again and again."""

    def __init__(self):
        self.lock, self.wrong = threading.Lock(), deque()

    def lets_in(self, password):
        """True, False, or None when there were too many wrong tries."""
        with self.lock:                 # one at a time: scrypt is slow on purpose
            now = time.monotonic()
            while self.wrong and now - self.wrong[0] > IN_SECONDS:
                self.wrong.popleft()
            if len(self.wrong) >= WRONG_PASSWORDS:
                return None
            try:
                salt, right = (bytes.fromhex(x) for x in PASSWORD.read_text().split())
            except (OSError, ValueError):
                return False
            if hmac.compare_digest(scrypt(password, salt), right):
                self.wrong.clear()
                return True
            self.wrong.append(now)
            return False


# ---- the download, a real Excel file

MARKS = {"good": "Good", "partly": "Partly", "wrong": "Wrong"}
STATES = {"ok": "Complete", "missing": "A step was missing", "failed": "Failed"}
COLUMNS = (("Time (Germany)", 17), ("Question", 50), ("Corrected spelling", 30), ("Topics", 30), ("Country", 9), ("Device", 20), ("My own visit", 9),
           ("Search", 16), ("Seconds", 9), ("Passages", 9), ("Read down to", 9), ("Dig Deeper", 9), ("My mark", 10), ("My note", 40), ("Passages that do not fit", 16),
           ("What was shown (Śrīla Prabhupāda)", 60), ("Looked at the ācāryas", 11), ("My mark (ācāryas)", 10), ("My note (ācāryas)", 40),
           ("What was shown (ācāryas)", 60), ("What the visitor did", 40))
DID = {"prabhupada:whole": "opened all passages", "prabhupada:read": "read a passage in full", "dig:seen": "opened Dig Deeper", "acharyas:seen": "looked at the ācāryas",
       "acharyas:read": "read an ācārya in full"}


def excel_row(row):
    his, theirs = row["answers"].get("prabhupada") or {}, row["answers"].get("acharyas") or {}
    names = {shelf: "\n".join(f"{n}. {x}" for n, x in enumerate(list_, 1)) for shelf, list_ in row["names"].items()}
    acts = [DID[a] for a in row["acts"] if a in DID]
    for act, words in (("open", "opened a source"), ("copy", "copied a passage")):
        if any(a.endswith(f":{act}") for a in row["acts"]):
            acts.append(words)
    first = his or theirs
    return (row["day"], row["words"], row["corrected"], ", ".join(t["name"] for t in row["topics"]), row["country"], row["device"], "yes" if row["own"] else "",
            STATES.get(first.get("state"), ""), round(first["ms"] / 1000, 1) if first.get("ms") else None, his.get("passages"), his.get("reach"), his.get("more"),
            MARKS.get(his.get("mark")), his.get("note"), ", ".join(map(str, his.get("unfit") or [])), names.get("prabhupada"),
            "yes" if theirs.get("seen") else "", MARKS.get(theirs.get("mark")), theirs.get("note"), names.get("acharyas"), ", ".join(acts))


def excel(rows):
    def cell(value, style):
        if value is None or value == "":
            return "<c/>"
        if isinstance(value, (int, float)):
            return f'<c s="{style}"><v>{value}</v></c>'
        text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]", "", value)[:32000]
        return f'<c s="{style}" t="inlineStr"><is><t xml:space="preserve">{escape(text)}</t></is></c>'

    ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    kind = "application/vnd.openxmlformats-officedocument.spreadsheetml"
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", f'{head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   f'<Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="{kind}.sheet.main+xml"/>'
                   f'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="{kind}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="{kind}.styles+xml"/></Types>')
        z.writestr("_rels/.rels", f'{head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr("xl/workbook.xml", f'{head}<workbook {ns} xmlns:r="{rel}"><sheets><sheet name="Questions" sheetId="1" r:id="rId1"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", f'{head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/>'
                   f'<Relationship Id="rId2" Type="{rel}/styles" Target="styles.xml"/></Relationships>')
        z.writestr("xl/styles.xml", f'{head}<styleSheet {ns}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
                   '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders>'
                   '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
                   '<xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>'
                   '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
        with z.open("xl/worksheets/sheet1.xml", "w") as sheet:
            widths = "".join(f'<col min="{n}" max="{n}" width="{w}" customWidth="1"/>' for n, (_, w) in enumerate(COLUMNS, 1))
            sheet.write(f'{head}<worksheet {ns}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
                        f'<cols>{widths}</cols><sheetData>'.encode())
            sheet.write(f'<row>{"".join(cell(name, 1) for name, _ in COLUMNS)}</row>'.encode())
            for row in rows:
                # A row is as high as its question needs, not as its twenty passages.
                sheet.write(f'<row ht="48" customHeight="1">{"".join(cell(value, 2) for value in excel_row(row))}</row>'.encode())
            sheet.write(b"</sheetData></worksheet>")
    return out.getvalue()


# ---- the door

class Door(BaseHTTPRequestHandler):
    protocol_version, server_version, sys_version, timeout = "HTTP/1.1", "door", "", 30

    def answer(self, status, body, kind="application/json; charset=utf-8"):
        if status in (401, 413):
            self.close_connection = True        # the rest of the request is not read
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)
        return status

    def error(self, status, code):
        return self.answer(status, json.dumps({"code": code}).encode())

    def do_GET(self):
        self.answer(200, b'{"ok": true}') if self.path == "/health" else self.error(404, "function")

    def do_POST(self):
        start, function = time.monotonic(), self.path.strip("/")
        known = function in READ or function in ("save", "sign-in", "sign-out")
        status = self.handle_question(function) if known else self.error(404, "function")
        print(f"{function if known else '-'} {status} {1000 * (time.monotonic() - start):.0f} ms", flush=True)

    def handle_question(self, function):
        given = hashlib.sha256((self.headers.get("Authorization") or "").removeprefix("Bearer ").encode("utf-8", "replace")).hexdigest()
        if not any([hmac.compare_digest(given, k) for k in self.server.keys]):
            return self.error(401, "key")
        length = self.headers.get("Content-Length") or "0"
        if not length.isdigit() or int(length) > MOST_BYTES:
            return self.error(413, "size")
        try:
            question = json.loads(self.rfile.read(int(length)) or b"{}")
        except ValueError:
            question = None
        if not isinstance(question, dict):
            return self.error(400, "json")
        try:
            return self.do(function, question)
        except Refused as e:
            code = str(e)
            return self.error(400 if code[:2] in ("22", "23", "42") else 503, code)

    def do(self, function, question):
        ask = self.server.database.call
        if function == "save":
            if self.server.full:
                return self.error(507, "full")
            question["who"] = self.server.mark.of(str(question.get("who") or ""))
            return self.answer(200, ask("save", question))
        if function == "sign-in":
            let_in = self.server.guard.lets_in(str(question.get("password") or "")[:200])
            if not let_in:
                return self.error(429, "wait") if let_in is None else self.error(403, "password")
            token = base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip("=")
            ask("sign_in", {"token": hashlib.sha256(token.encode()).hexdigest()})
            return self.answer(200, json.dumps({"token": token}).encode())
        token = {"token": hashlib.sha256((self.headers.get("X-Review") or "").encode("utf-8", "replace")).hexdigest()}
        if ask("known", token) != b"true":
            return self.error(403, "signed_out")
        if function == "sign-out":
            return self.answer(200, ask("sign_out", token))
        if function == "download":
            return self.answer(200, excel(json.loads(ask("download", question))), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        return self.answer(200, ask(function, question))

    def log_message(self, *_):
        pass


def keep_tidy(server):
    """Every hour: what is older than KEEP_MONTHS goes, and a full database is noticed long before the disk is."""
    while True:
        try:
            size = int(server.database.call("tidy", {"months": KEEP_MONTHS}))
            server.full = size > MOST_GB * 1024 ** 3
            print(f"tidy {size / 1024 ** 2:.0f} MB{' FULL: nothing more is kept' if server.full else ''}", flush=True)
        except Refused as e:
            print(f"tidy failed: {e}", flush=True)
        time.sleep(3600)


def main():
    if sys.argv[1:] == ["new-password"]:
        print(new_password())
        return
    keys = [k for k in KEYS.read_text().split() if len(k) == 64]
    if not keys:
        sys.exit("no key")
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Door)
    server.daemon_threads, server.keys, server.database = True, keys, Database(LINES)
    server.mark, server.guard, server.full = DayMark(), Guard(), False
    threading.Thread(target=keep_tidy, args=(server,), daemon=True).start()
    print("open", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
