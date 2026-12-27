/**
 * 35-ask-page.ts — What the Ask page says: example questions, and the previous
 * ācāryas' books
 *
 * The books are counted from the library itself (167 volumes; every volume
 * counts as one book, and a book with several writers stands under each name, so
 * the lists add up to more). Together they name every one of the 167 books.
 * The four quotations stand word for word in the library's English editions.
 * Change a number here only after counting the library again.
 */

/** Ten questions in the "Example questions" pop-up. */
export const EXAMPLE_QUESTIONS: readonly string[] = [
  "What is the purpose of human life?",
  "How to control the mind?",
  "What happens after death?",
  "How can I overcome anger?",
  "Why do good people suffer?",
  "How can I chant with attention?",
  "How do I find a genuine spiritual master?",
  "Can I serve Kṛṣṇa with a busy life?",
  "How is love different from lust?",
  "How do I bear the loss of a loved one?",
];

/** What the devotee in the library part asks, one after the other. */
export const DEVOTEE_QUESTIONS: readonly string[] = [
  "How to control the mind?",
  "What happens after death?",
  "Why do good people suffer?",
  "How can I chant with attention?",
  "How can I overcome anger?",
  "What is the purpose of human life?",
];

/** What stands in the library, in rounded-down true numbers. */
export const LIBRARY_NUMBERS = [
  { n: 34, plus: false, label: "Books", desc: "Bhagavad-gītā, Śrīmad-Bhāgavatam, Caitanya-caritāmṛta, The Nectar of Devotion, and 30 more titles." },
  { n: 3800, plus: true, label: "Talks", desc: "Lectures, conversations, morning walks and interviews. It always says who is speaking." },
  { n: 6700, plus: true, label: "Letters", desc: "His letters to disciples, friends and world leaders, each with its date and place." },
] as const;

/** The name of a book; with a number, it stands in so many volumes. */
export type LibraryBook = string | readonly [name: string, volumes: number];

export interface AcharyaBooks {
  name: string;
  /** Volumes in the library: own books and commentaries together. */
  volumes: number;
  parts: readonly { kind: BookKind; books: readonly LibraryBook[] }[];
}

type BookKind = "Own books" | "Commentaries" | "Books";

/** A writer of whom the library has one book. */
const one = (name: string, book: string, kind: BookKind = "Own books"): AcharyaBooks =>
  ({ name, volumes: 1, parts: [{ kind, books: [book] }] });

export const ACHARYA_BOOKS: readonly AcharyaBooks[] = [
  {
    name: "Śrīla Rūpa Gosvāmī",
    volumes: 13,
    parts: [
      {
        kind: "Own books",
        books: [
          ["Bhakti-rasāmṛta-sindhu", 2], "Dāna-keli-kaumudī", "Haṁsadūta", "Kṛṣṇa-janma-tithi-vidhi",
          "Laghu-bhāgavatāmṛta", "Lalita-mādhava", "Mathurā-māhātmya", "Rādhā-kṛṣṇa-gaṇoddeśa-dīpikā",
          "Stavamālā", "Uddhava-sandeśa", "Ujjvala-nīlamaṇi", "Vidagdha-mādhava",
        ],
      },
    ],
  },
  {
    name: "Śrīla Sanātana Gosvāmī",
    volumes: 13,
    parts: [
      {
        kind: "Own books",
        books: [
          ["Bṛhad-bhāgavatāmṛta", 3], ["Hari-bhakti-vilāsa", 6], "Kṛṣṇa-līlā-stava",
        ],
      },
      {
        kind: "Commentaries",
        books: [
          ["Bṛhad-vaiṣṇava-toṣaṇī on Śrīmad-Bhāgavatam (Canto 10)", 3],
        ],
      },
    ],
  },
  {
    name: "Śrīla Raghunātha dāsa Gosvāmī",
    volumes: 5,
    parts: [
      {
        kind: "Own books",
        books: [
          "Dāna-keli-cintāmaṇi", "Manaḥ-śikṣā", "Muktā-carita", "Stavāvalī", "Vilāpa-kusumāñjali",
        ],
      },
    ],
  },
  {
    name: "Śrīla Jīva Gosvāmī",
    volumes: 34,
    parts: [
      {
        kind: "Own books",
        books: [
          "Bhagavat-sandarbha", "Bhakti-sandarbha", "Gāyatrī-vyākhyā", ["Gopāla-campū", 2], "Gopāla-virudāvalī",
          "Kṛṣṇa-sandarbha", "Mādhava-mahotsava", "Paramātma-sandarbha", "Prīti-sandarbha",
          "Rādhā-kṛṣṇa-arcana-dīpikā", "Saṅkalpa-kalpavṛkṣa", "Tattva-sandarbha", "Yogasāra-stotra",
        ],
      },
      {
        kind: "Commentaries",
        books: [
          ["Bhakti-rasāmṛta-sindhu", 2], "Dig-darśanī-ṭīkā on Brahma-saṁhitā",
          ["Laghu-vaiṣṇava-toṣaṇī on Śrīmad-Bhāgavatam (Canto 10)", 3],
          ["Krama-sandarbha on Śrīmad-Bhāgavatam (Cantos 1 to 12)", 13], "Ujjvala-nīlamaṇi",
        ],
      },
    ],
  },
  {
    name: "Śrīla Prabodhānanda Sarasvatī",
    volumes: 9,
    parts: [
      {
        kind: "Own books",
        books: [
          "Āścarya-rāsa-prabandha", "Caitanya-candrāmṛta", "Kāma-gāyatrī: Explanation of the Mantra",
          "Navadvīpa-śataka", "Rādhā-rasa-sudhā-nidhi", "Saṅgīta-mādhava", "Śruti-stuti-vākya",
          "Vṛndāvana-mahimāmṛta",
        ],
      },
      {
        kind: "Commentaries",
        books: [
          "Gīta-govinda",
        ],
      },
    ],
  },
  {
    name: "Śrīla Kavi Karṇapūra",
    volumes: 5,
    parts: [
      {
        kind: "Own books",
        books: [
          "Ānanda-vṛndāvana-campū", "Caitanya-candrodaya", "Caitanya-carita-mahākāvya", "Gaura-gaṇoddeśa-dīpikā",
          "Kṛṣṇāhnika-kaumudī",
        ],
      },
    ],
  },
  {
    name: "Śrīla Kṛṣṇadāsa Kavirāja Gosvāmī",
    volumes: 2,
    parts: [
      {
        kind: "Own books",
        books: [
          "Govinda-līlāmṛta",
        ],
      },
      {
        kind: "Commentaries",
        books: [
          "Kṛṣṇa-karṇāmṛta",
        ],
      },
    ],
  },
  {
    name: "Śrīla Narottama dāsa Ṭhākura",
    volumes: 1,
    parts: [
      {
        kind: "Own books",
        books: [
          "Prema-bhakti-candrikā",
        ],
      },
    ],
  },
  {
    name: "Śrīla Viśvanātha Cakravartī Ṭhākura",
    volumes: 34,
    parts: [
      {
        kind: "Own books",
        books: [
          "Bhāgavatāmṛta-kaṇā", "Bhakti-rasāmṛta-sindhu-bindu", "Camatkāra-candrikā",
          "Defining Parakīya and Defeating Svakīya", "Kṛṣṇa-bhāvanāmṛta", "Mādhurya-kādambinī",
          "Mantrārtha-dīpikā", "Nikuñja-keli-virudāvalī", "Prema-sampuṭikā", "Rāga-vartma-candrikā",
          "Rūpa-cintāmaṇi", "Saṅkalpa-kalpadruma", "Stavāmṛta-laharī", "Surata-kathāmṛta",
          "Ujjvala-nīlamaṇi-kiraṇa", "Vraja-rīti-cintāmaṇi",
        ],
      },
      {
        kind: "Commentaries",
        books: [
          "Sārārtha-varṣiṇī on Bhagavad-gītā", ["Bhakti-rasāmṛta-sindhu", 2], "Gopāla-tāpanī Upaniṣad",
          ["Sārārtha-darśinī on Śrīmad-Bhāgavatam (Cantos 1 to 12)", 12], "Ujjvala-nīlamaṇi", "Vidagdha-mādhava",
        ],
      },
    ],
  },
  {
    name: "Śrīla Baladeva Vidyābhūṣaṇa",
    volumes: 14,
    parts: [
      {
        kind: "Own books",
        books: [
          "Aiśvarya-kādambinī", "Prameya-ratnāvalī", "Siddhānta-darpaṇa", "Siddhānta-ratna",
          "Vedānta-syamantaka",
        ],
      },
      {
        kind: "Commentaries",
        books: [
          "Gītā-bhūṣaṇa on Bhagavad-gītā", "Gopāla-tāpanī Upaniṣad", "Īśopaniṣad", "Laghu-bhāgavatāmṛta",
          "Vaiṣṇava-ānandinī on Śrīmad-Bhāgavatam (Canto 10)", "Stavamālā", "Tattva-sandarbha",
          "Viṣṇu-sahasra-nāma-stotra", "Govinda-bhāṣya on Brahma-sūtras (Vedānta-sūtra)",
        ],
      },
    ],
  },
  {
    name: "Śrīla Bhaktivinoda Ṭhākura",
    volumes: 24,
    parts: [
      {
        kind: "Own books",
        books: [
          "Āmnāya-sūtra", "Bhajana-rahasya", "Bhakti-tattva-viveka", "Bhaktyāloka", "Caitanya-śikṣāmṛta",
          "Daśa-mūla-tattva", "Datta-kaustubha", "Gaurāṅga-līlā-smaraṇa-maṅgala-stotra",
          "Godruma-candra-bhajanopadeśa", "Harināma-cintāmaṇi", "Jaiva-dharma", "Kṛṣṇa-saṁhitā",
          "Navadvīpa-bhāva-taraṅga", "Navadvīpa-dhāma-māhātmya", "Pīyūṣa-varṣiṇī-vṛtti", "Prema-pradīpa",
          "Sammodana-bhāṣya", "Svaniyama-dvādaśaka", "Tattva-sūtra", "Tattva-viveka",
        ],
      },
      {
        kind: "Commentaries",
        books: [
          "Rasika-rañjana and Vidvad-rañjana on Bhagavad-gītā", "Brahma-saṁhitā", "Caitanya Upaniṣad",
          "Īśopaniṣad",
        ],
      },
    ],
  },
  {
    name: "Śrīla Bhaktisiddhānta Sarasvatī Ṭhākura",
    volumes: 1,
    parts: [
      {
        kind: "Commentaries",
        books: [
          "Śrī Brahma-saṁhitā",
        ],
      },
    ],
  },
];

/** The other writers. They stand under the lamps, each with the book itself. */
export const OTHER_WRITERS: readonly AcharyaBooks[] = [
  one("Bilvamaṅgala Ṭhākura", "Kṛṣṇa-karṇāmṛta"),
  one("Dhyānacandra Gosvāmī", "Gaura-govindārcana-smaraṇa-paddhati"),
  one("Govinda dāsa", "Govinda dāsa's Kaḍacā"),
  one("Govindadeva Kavi", "Gaura-kṛṣṇodaya"),
  one("Jagadānanda Paṇḍita", "Prema-vivarta"),
  one("Jayadeva Gosvāmī", "Gīta-govinda"),
  one("Murāri Gupta", "Murāri Gupta's Kaḍacā"),
  one("Narahari Sarakāra", "Kṛṣṇa-bhajanāmṛta"),
  one("Nayanānanda dāsa", "Preyo-bhakti-rasārṇava"),
  one("Pujārī Gosvāmī", "Gīta-govinda", "Commentaries"),
  one("Rāghava Gosvāmī", "Kṛṣṇa-bhakti-ratna-prakāśa"),
  one("Rāmānanda Rāya", "Jagannātha-vallabha-nāṭaka"),
  one("Śrīnivāsa Ācārya", "Catuḥ-ślokī-bhāṣya"),
  one("Vopadeva", "Harilīlā"),
];

/** Commentators on the Upaniṣads who belong to other schools. */
export const OTHER_SCHOOLS: readonly AcharyaBooks[] = [
  {
    name: "Ranga Rāmānuja",
    volumes: 10,
    parts: [
      {
        kind: "Commentaries",
        books: [
          "Aitareya Upaniṣad", "Bṛhad-āraṇyaka Upaniṣad", "Chāndogya Upaniṣad", "Kaṭha Upaniṣad", "Kena Upaniṣad",
          "Māṇḍūkya Upaniṣad", "Muṇḍaka Upaniṣad", "Praśna Upaniṣad", "Śvetāśvatara Upaniṣad", "Taittirīya Upaniṣad",
        ],
      },
    ],
  },
  one("Madhvācārya", "Īśopaniṣad", "Commentaries"),
  one("Vedānta Deśika", "Īśopaniṣad", "Commentaries"),
];

/** The books in which our copy names nobody. */
export const WITHOUT_A_NAME: AcharyaBooks = {
  name: "Without a named writer",
  volumes: 3,
  parts: [{ kind: "Books", books: ["Kali-santaraṇa Upaniṣad", "Sarasvatī-jayaśrī, Śrī-parva", "Sātvata-tantra"] }],
};

/** Words of the previous ācāryas about the mind; the writer is shown on asking. */
export const ACHARYA_WORDS: readonly { text: string; writer: string; place: string }[] = [
  { text: "He who controls the mind is a controller of all the senses.", writer: "Śrīla Viśvanātha Cakravartī Ṭhākura", place: "Sārārtha-darśinī, on Śrīmad-Bhāgavatam 11.23.47" },
  { text: "The mind will be controlled automatically by attachment to the Lord through performance of bhakti alone.", writer: "Śrīla Jīva Gosvāmī", place: "Bhakti-sandarbha, section 61" },
  { text: "One should put great effort into curbing restlessness or fickleness of the mind, because by attaining a steady mind, one can begin to relish the nectar of the name in no time at all.", writer: "Śrīla Bhaktivinoda Ṭhākura", place: "Harināma-cintāmaṇi, chapter 12" },
  { text: "You are really mighty-armed if you can defeat the best of warriors, the chief combatant, the mind, with the weapon of yoga.", writer: "Śrīla Baladeva Vidyābhūṣaṇa", place: "Gītā-bhūṣaṇa, on Bhagavad-gītā 6.35" },
];
