# The visit book: a count of visits, the questions and the exact answers

The website tells this small program what happened, and the owner's private page
`/review` reads it back: how many visits, what was asked, and word for word
what was shown. It runs on the library's server but apart from the books.

| File | What it is |
| --- | --- |
| `visits.sql` | the database `visits`: its tables, and the few functions anybody may run |
| `visits.py` | the service on 127.0.0.1:8772, only Python and libpq, no packages |
| `server_visits.sh` | puts it on the server, opens and closes its address |
| `check.py` | writes a made-up question, reads it back, takes it away: is all well? |

## What is kept, and what is not

- **A count of visits:** one number for each day, how often the website was opened.
- **A question:** the words as typed, the corrected spelling, the topics, and
  the time.
- **The answer:** the same data the visitor's page received, passage by passage
  in the same order. A passage shown a thousand times is stored once.
- **The owner's judgement:** good, partly, wrong, a note, passages that do not fit.
- **Nothing about who asked.** No name, no internet address, no country, no
  device, no cookie, and nothing that would tie two questions together. None of
  it even reaches this program.
- After 12 months everything is deleted (`VISITS_KEEP_MONTHS`).
- At 20 GB nothing more is taken (`VISITS_MOST_GB`), long before the disk is full.

## Who can do what

The website's key (the same as the library door's) may only write. Reading also
needs somebody signed in with the owner's password; after ten wrong tries within
ten minutes nobody gets in for a while. The database login may run the functions
at the foot of `visits.sql` and nothing else; it can read no table and has no
rights in the library. The website works the same when this program is away.

## Setting it up

```bash
bash server_visits.sh prepare        # the database and the service; nothing is open yet
bash server_visits.sh password       # prints the password for /review once
bash server_visits.sh open           # <LIBRARY_API_URL>/visits/
KEY=... PASSWORD=... python3 -I check.py                                      # wanted: ALL WELL
KEY=... PASSWORD=... python3 -I check.py https://<address>/<door>/visits      # the same through nginx
```

The nightly backup must hold the database `visits` as well. The website needs no
new setting: it asks at `LIBRARY_API_URL` with `/visits/` behind it.

When the library door's key changes, run `systemctl restart website-visits` too:
the program reads the key only when it starts.

The server's own log shows how long a call took, never its words: `visits.sql`
switches the values off for this login.

A forgotten password: `bash server_visits.sh password` makes a new one and signs
every device out. To close or remove everything, see the head of
`server_visits.sh`. The website then keeps nothing and says so on `/review`.

Measured on a test computer with 4,000 made-up questions of 150 passages each: 7 ms
to keep an answer, 0.3 s for the whole overview, 71 MB of disk.
