"""python -m unittest test_names.py: names are put right, and ordinary English stays as it was."""
import unittest

from names import correct


class Names(unittest.TestCase):
    def test_names_written_by_ear(self):
        for heard, right in [
            ("Why do devotees fast on ekkadshi?", "Why do devotees fast on ekadashi?"),
            ("Who was Haridas Thakur?", "Who was Haridasa Thakur?"),
            ("What is Naam Aparad?", "What is Nama Aparadha?"),
            ("What is the difference between atma and parmatma?", "What is the difference between atma and paramatma?"),
            ("What happens in Kali Yug?", "What happens in Kali Yuga?"),
        ]:
            self.assertEqual(correct(heard)[0], right)

    def test_english_stays(self):
        for text in [
            "How can I control my mind when I am angry with my family?",
            "What are the four regulative principles and sixteen rounds?",
            "Is it wrong to eat onions and mushrooms?",
            "What did Krishna tell Arjuna in the Bhagavad Gita 2.13?",
        ]:
            self.assertEqual(correct(text), (text, []))


if __name__ == "__main__":
    unittest.main()
