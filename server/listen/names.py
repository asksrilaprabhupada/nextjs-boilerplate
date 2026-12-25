"""names.py: puts Sanskrit names right that the speech program wrote by ear.

"Hadidas Thakur" -> "Haridasa Thakura", "sharnagti" -> "sharanagati".

The rule is careful on purpose. A word is changed only when it is not a normal
English word and when it sounds almost like a name from the library. Everything
else stays exactly as it was heard. names.txt holds the names, most frequent
first (made by make_names.py from the library's own talks and books).
"""
import os
import re
import unicodedata
from functools import lru_cache

from rapidfuzz.distance import Levenshtein
from wordfreq import zipf_frequency

HERE = os.path.dirname(os.path.abspath(__file__))
WORD = re.compile(r"[A-Za-zÀ-ɏḀ-ỿ]+")

# Letters that sound alike in an Indian or a Western mouth.
SOUNDS = [
    ("ksh", "ks"), ("x", "ks"), ("chh", "c"), ("ch", "c"), ("sh", "s"), ("ph", "p"), ("bh", "b"),
    ("dh", "d"), ("th", "t"), ("gh", "g"), ("kh", "k"), ("jh", "j"), ("gy", "j"), ("jn", "j"), ("z", "j"),
    ("w", "v"), ("ee", "i"), ("oo", "u"), ("ou", "u"), ("y", "i"), ("q", "k"), ("ck", "k"),
]


def plain(word):
    word = unicodedata.normalize("NFD", word.lower())
    return "".join(c for c in word if "a" <= c <= "z")


@lru_cache(maxsize=20000)
def sound(word):
    """The word as it sounds: no accents, no doubled letters, one short vowel, no last vowel."""
    word = plain(word)
    for a, b in SOUNDS:
        word = word.replace(a, b)
    word = re.sub(r"(.)\1+", r"\1", word)
    word = word.replace("ri", "r")
    word = re.sub(r"[aeiou]+$", "", word)
    return re.sub(r"[aeou]", "a", word)


def _load():
    names, by_sound = [], {}
    with open(os.path.join(HERE, "names.txt"), encoding="utf-8") as file:
        for line in file:
            name = line.strip()
            if not name or name.startswith("#"):
                continue
            key = sound(name)
            if len(key) < 2:
                continue
            names.append((name, key))
            by_sound.setdefault(key, []).append(name)
    return names, by_sound, {plain(n) for n, _ in names}


NAMES, BY_SOUND, KNOWN = _load()


@lru_cache(maxsize=20000)
def english(word):
    return zipf_frequency(plain(word), "en") >= 2.6


@lru_cache(maxsize=20000)
def nearest(word):
    """The library's name for a word written by ear, or None."""
    key = sound(word)
    if len(key) < 2:
        return None
    if key in BY_SOUND:
        # Yug sounds like yoga and like yuga: take the one written most alike.
        return min(BY_SOUND[key], key=lambda name: Levenshtein.distance(plain(name), plain(word)))
    if len(key) < 5:
        return None
    allowed = 1 if len(key) < 8 else 2
    best = None
    for rank, (name, other) in enumerate(NAMES):
        if other[0] != key[0] or abs(len(other) - len(key)) > allowed:
            continue
        distance = Levenshtein.distance(key, other, score_cutoff=allowed)
        if distance <= allowed and (best is None or distance < best[0]):
            best = (distance, rank, name)
    return best[2] if best else None


def correct(text):
    """Returns the text with names put right, and the list of changes (heard, written)."""
    changes = []

    def one(match):
        word = match.group(0)
        if plain(word) in KNOWN or english(word) or len(word) < 3:
            return word
        name = nearest(word)
        if not name or plain(name) == plain(word):
            return word
        if word[0].isupper():
            name = name[0].upper() + name[1:]
        changes.append((word, name))
        return name

    return WORD.sub(one, text), changes
