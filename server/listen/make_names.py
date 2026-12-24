"""make_names.py: makes names.txt from the library's own text.

    python make_names.py pieces.jsonl.gz > names.txt

A name is a word that ordinary English does not know and that stands in the
middle of an English sentence, so the words of quoted Sanskrit verses stay out.
"""
import collections
import gzip
import json
import re
import sys
import unicodedata

from wordfreq import zipf_frequency

WORD = re.compile(r"[^\W\d_]+")


def everyday(word):
    """kṛṣṇa -> krishna, caitanya -> chaitanya (only where the book uses accents)."""
    if re.search(r"[^\x00-\x7f]", word):
        for a, b in [("ṛṣṇ", "rishn"), ("ṣṇ", "shn"), ("jñ", "gy"), ("ś", "sh"), ("ṣ", "sh"), ("ṛ", "ri"),
                     ("ṝ", "ri"), ("cch", "CC"), ("ch", "CC"), ("c", "ch"), ("CC", "chh")]:
            word = word.replace(a, b)
        word = "".join(c for c in unicodedata.normalize("NFD", word) if not unicodedata.combining(c))
    return re.sub(r"[^a-z]", "", word)


zipf = {}


def known(word, level):
    if word not in zipf:
        zipf[word] = zipf_frequency(word, "en")
    return zipf[word] >= level


count, books, seen = collections.Counter(), collections.defaultdict(set), set()
with gzip.open(sys.argv[1], "rt", encoding="utf-8") as file:
    for line in file:
        piece = json.loads(line)
        words = WORD.findall(unicodedata.normalize("NFC", piece["text"]).lower())
        for i, word in enumerate(words):
            if len(word) < 3 or (word.isascii() and known(word, 2.6)):
                continue
            before = i > 0 and words[i - 1].isascii() and known(words[i - 1], 4.5)
            after = i + 1 < len(words) and words[i + 1].isascii() and known(words[i + 1], 4.5)
            if before and after:
                count[word] += 1
                books[word].add(piece["book"])

ENGLISH_ENDING = re.compile(r"(ness|ful|less|ly|ship|ism|ist|ity|ing|ed|ous|ment|tion|sion|able|ible|al|ally|er|ers|ure|ive|hood|herd|gods?|soul|isms|ists)$")
# Words that English dictionaries know too, or that the rule below would miss.
BY_HAND = """krishna yoga yogi guru dharma karma maya mantra swami goswami bhakti bhakta chaitanya mahaprabhu srila
srimad srimati bhagavad gita bhagavatam vishnu rama radha radharani shiva brahma indra arjuna hanuman sita lakshmi
nityananda gauranga gaura vrindavan mathura mayapur navadvip dvaraka yamuna ganges ganga puri jagannath prasad prasadam
ekadashi janmashtami japa kirtan sankirtan tulasi tilak murti arati aarti puja yajna yuga kali satya veda vedic vedanta
upanishad purana ramayana mahabharata maharaja prabhu prabhupada mataji avatar atma paramatma brahman brahmin moksha
mukti samadhi samsara sattva rajas tamas prema rasa lila leela seva sadhu sadhana ashram ashrama gopi gopis govinda
gopala damodara madhava keshava narayana narasimha nrisimha iskcon hare""".split()

total, spread, accented = collections.Counter(), collections.defaultdict(set), collections.Counter()
for word, n in count.items():
    name = everyday(word)
    if not word.isascii():
        accented[name] += n
    total[name] += n
    spread[name] |= books[word]
for name in list(total):  # caitanya and chaitanya are one name
    other = re.sub(r"c(?![hk])", "ch", name)
    if other != name and accented[name] < accented[other]:
        total[other] += total.pop(name)
print("# Made by make_names.py. Most frequent first.")
print("\n".join(BY_HAND))
for name, n in total.most_common():
    if n < 25 or len(spread[name]) < 4 or len(name) < 3 or name in BY_HAND:
        continue
    if accented[name] >= 5 or (not known(name, 2.0) and not ENGLISH_ENDING.search(name)):
        print(name)
