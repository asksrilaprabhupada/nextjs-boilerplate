/**
 * 37-doorway-photos.ts — The photographs of the doorway, and their pace
 *
 * Two sets: landscape from 768 px up, portrait below. For every photograph its
 * own shape (`shape`, width divided by height) and the place of Śrīla
 * Prabhupāda's head in it (`head`, in parts of the picture: the middle from the
 * left, the top of the head and the chin from the top) are written here, measured
 * by hand. From these the style sheet works out, for any screen, a size and a
 * place in which his whole head stands above the words (.asp-ph-fit in
 * app/redesign.css). A new photograph needs its own numbers.
 *
 * `grade` is the soft colour laid over the print. `soft` is the same photograph,
 * 48 pixels wide and out of focus (about 250 bytes, inside the page): it stands
 * until the first photograph is loaded, and it fills the sides of a screen that is
 * wider than a photograph can be.
 *
 * No browser and no React here, so the rules can be tested on their own.
 */
export interface DoorwayPhoto {
  src: string;
  soft: string;
  grade: string;
  shape: number;
  head: { x: number; top: number; chin: number };
}

const SOFT = {
  "with-disciples": "UklGRvYAAABXRUJQVlA4IOoAAABQBwCdASowACAAPwF2sVGrJ6SiqqoBYCAJZgCdM2JwxEZ0sA3Zl2jKnYUdOJFhif2PkY5pn7LcsPG0jlF7ennJljoAAM2dBfDOl90VS06HmJcY+bJUo0x7lplWaLHbJwrM1Wq9C6VTYyqqe3oiGa/7xGAMzVBkX99XNcbkXcfOLtDxD63Yf3oe0R+KYA/lt7M8IZeohyddZmXeXvNy+lNA6nxL+tN7e1UOH2OjQFFWZggOxB4FX99rEjYfiCTvGZqgGcLTMgZxPtJ3MFHnx58i0hlTyFVo/UoOUaShNXnn4Db7cpMcDXCngAA=",
  "vrindavan-deities": "UklGRgIBAABXRUJQVlA4IPYAAAAwCACdASowACAAPq1Em0mmI6IhNVgMAMAViWMAv2sACKgTGeqIzUxly/54UByvCZ61tQF7vQYPIDSnJnUjCfiSUvktuurl1qMdAAD+/m3122UgpPZyqny9sVamNJ/Nu7YjNmfE/DG0K8VRqhtSBD3fxDbEczG9Ey6ahi8lvTp3REr86EH6bX86nyP3lw5IzFzv7X8NM0bGNHw/i0IzvOjKe9BPOw0mxDbkHTbzS0dSkz2jUuxrhEfc6jm1TTtl7lKjZVpMWz0wkxebXKpjhcvTtUJ6dIWPPYaQkMkMWMZiRkx0e74fdH1x21hLyuMSPR728RAAAAA=",
  "new-york-1965": "UklGRsQAAABXRUJQVlA4ILgAAABQBwCdASowACIAPplAmEmlpCKhPHn4ALATCWkA0JAlESLKVVYBur/srXdrOEOIv+M2NqquzBu3sNRdpwZ+LtqOgusoAP7zyH8baWwOG5Y3d9vOvmK32KpLz6IF3palqoZQPng2Thi9rwY9JeVFkyIlxvBPbmLvJStYOh7WLqOGeG/o2biL0dBjKaZnplNkApv7+fRXLCh4JBEJXZaHlxlUo0M45MtFiZQCH8gOC9nz/Di8XXOZ9gAA",
  "jaladuta-1965": "UklGRsAAAABXRUJQVlA4ILQAAADQBwCdASowACQAPqlCm0mmI6KhNVgNUMAVCWkAAL8O2GZNDUGM5Ou/94q/KsRDaXkuINVuI+H2jEmMWvW3nPseUm+8U+aRAAD+/HmeHasSK7KUYZR4Wb1TMUg8St5IJm4VU0nldOuhAn5jeSLwjRmJiUpt7wu4dptM+o3euRrmvE0eZvpzSCPXiU6XnGujR+hNBVegQcVB60svEr27TIo+hnsligUqSbpaWc8m/rtxzEAAAAA=",
  "morning-walk": "UklGRuoAAABXRUJQVlA4IN4AAACwBgCdASowABsAPrVSoUynJKMiJWzI4BaJQBOmaL+mAwdx5pCRdRSRlfD33nEdrvIJsmXhbtvTKV6c5Oh8QAD+9lYQdXW4exessFvgaenCp+MbKEj7zNTcHFIQ8oU5SkkiDKMy3hG+t97myPW7JIkRcW7RVmAi0e5OTO92/fBPsWRE8t/K/0wPqGi10CdZG6JW1N1lV3pQVKEZu1xQYsnpDIhpxb7JGkkdFcfutisFhRL3TM/nGFtHDKdd7rEcLSvWL6Ju84wMvm5nAlAocn503GSE/xwzvNe6Rr6AAAA=",
  "folded-hands": "UklGRtoAAABXRUJQVlA4IM4AAADQBwCdASoiADAAPp1AmUmlpCKhONtsALATiWUAuzP3QvMwrZRVdBblQ3QtlrSDk4RGbSp9j9QWdlkOBBX3AZM/hG6rfxhmgAD+9pPnP0iRY4a8fydz1bvcy8bZtB99bDoFPD6mygeuM/q/5W9gi978lLaENgtPrpPttZKN01zFpZIhhJr1KstyLELac1TWq43y6RtFbZ6sts2YRlRHz3LSn7lvQCK5LINsrWNJQTC2if2ZEKtYQzF02TowSc5mdauXKL+yZwbnkQ6nUEOAAA==",
  "lecturing": "UklGRjIBAABXRUJQVlA4ICYBAADwCACdASolADAAPrVSnkunJSKhqrqsAOAWiUAWdnU2MB6sD1X9ksi+zLnv9ph1LOxUCnX3QiOjQ1gGxccVhXCAFGz99qmRRPa4hPRy2fdykAD+/XJ0Nibu+yJhTFQsqkYAhN+zvGvk0Zm90Yf8c3mf9H6zmCtPOvaDX/LrVYSswDKvNtMzWF7f43T8ceMas+cUEpE89t6iYrtmzZN/mZsEd/wnHzoJp7htCI+kseV5HdFfdX5WKkyIA9PyhlW5uCe328zuEas4anlqxNPE/k8kVQTPLIgIj1YvJ5+BhFNetZM7AVMFvLBv7udpekpDRd6jECJ8ldOikCG4sm0UZLuduht+kxSk9C58dk9RacLUKafHh61TtbCeK5ijounUiqxLlScAAAA=",
  "paris": "UklGRgoBAABXRUJQVlA4IP4AAACwCACdASojADAAPq1GnUmmI6MhMdmcAMAViUAVhmaRJXWXjuTapXq6jtTFK4cHcpCscfKjORqTCg/FOX3wpjhrq2cUzrmLxpmZT7lYMQAA/vvemHzAcYsMIkPnEajPqlNS7wnHGfdwQNB7oe9cqbF2H6oUMospPwXp9AP1RCniIRzgdfE3GJO37OLj3Iv3XB2ctp9ychohJ50LqeDaUqa8KM5Tdaz/ADRFtzg0IvhUOV/kkC6gKlrjf+AS9nQq2hoyzHjMHk6Bf7mBG1vGvliAK6WqGnPu54yYNZM0qYdNV8zbzPuPWIczejIzKbZAI4xVTbNpSNoNUpGoLoAAAA==",
  "translating": "UklGRhoBAABXRUJQVlA4IA4BAAAwCQCdASowAC8APv1sq08rJiQiMdZsAWAfiWYAs7OWwKUJxEfPKNMkb65veCd94e1PG/cv+Inlg0xMkypwZz8Pv243XiKdOVOkzDpuYh7X9W5AAPaxlSj3YzHINqrerPcWHW/1+sqV1xIWekm/PWsE8LddoSTGMlgG07BtOdnN6sNBsye9tp1NguvEM7R48bXty+NXBnWmwDhdjovPldrRyaR104kSdamEJ0ITbA56j0UpdYkqDpMC6GrS/NpTavNRxej6pEbySPmRxQquaS05dDFXVJJMbiWLtR1H/Z+R4OoRGLfVvxYX9Ua5DgMUiWw5VP04ybpPkKrnkfG2wl+M6h1Wy/U8bAMbfBVAAAA=",
} as const;

const WARM = "linear-gradient(165deg, rgba(255,176,90,0.55), rgba(140,70,20,0.45))";
const TEAL = "linear-gradient(180deg, rgba(0,105,125,0.55), rgba(255,140,60,0.45))";
const ROSE = "linear-gradient(170deg, rgba(255,150,175,0.5), rgba(95,45,100,0.5))";
const VIOLET = "linear-gradient(160deg, rgba(139,110,224,0.6), rgba(255,200,120,0.35))";
const SEPIA = "linear-gradient(170deg, rgba(255,222,160,0.6), rgba(255,196,120,0.4))";
const LAMP = "radial-gradient(ellipse 80% 70% at 60% 30%, rgba(255,215,130,0.6), rgba(70,40,15,0.5))";

/** Shape, and where his head is: middle from the left, top and chin from the top. */
const FRAME: Record<keyof typeof SOFT, readonly [shape: number, x: number, top: number, chin: number]> = {
  "with-disciples": [1566 / 1049, 0.621, 0.161, 0.396],
  "vrindavan-deities": [1200 / 793, 0.535, 0.345, 0.535],
  "new-york-1965": [1184 / 844, 0.38, 0.26, 0.52],
  // The ship: no face, so the hull with its name stands in that place.
  "jaladuta-1965": [1140 / 855, 0.5, 0.3, 0.6],
  "morning-walk": [620 / 350, 0.545, 0.235, 0.575],
  "folded-hands": [548 / 768, 0.45, 0.065, 0.345],
  "lecturing": [972 / 1261, 0.5, 0.125, 0.4],
  "paris": [939 / 1272, 0.44, 0.305, 0.39],
  "translating": [526 / 520, 0.59, 0.075, 0.38],
};

function photo(name: keyof typeof SOFT, grade: string): DoorwayPhoto {
  const [shape, x, top, chin] = FRAME[name];
  return {
    src: `/images/redesign/photos/${name}.webp`,
    soft: `data:image/webp;base64,${SOFT[name]}`,
    grade,
    shape,
    head: { x, top, chin },
  };
}

/** Computer and iPad. The first one is also named in app/redesign.css. */
export const LANDSCAPE: readonly DoorwayPhoto[] = [
  photo("with-disciples", WARM),
  photo("vrindavan-deities", TEAL),
  photo("lecturing", LAMP),
  photo("new-york-1965", ROSE),
  photo("jaladuta-1965", VIOLET),
  photo("folded-hands", WARM),
  photo("morning-walk", SEPIA),
  photo("translating", LAMP),
];

/** Phone. The first one is also named in app/redesign.css. */
export const PORTRAIT: readonly DoorwayPhoto[] = [
  photo("folded-hands", WARM),
  photo("with-disciples", TEAL),
  photo("lecturing", ROSE),
  photo("vrindavan-deities", VIOLET),
  photo("paris", SEPIA),
  photo("new-york-1965", LAMP),
  photo("translating", WARM),
];

/** A new photograph every five seconds (the owner, 25 December 2026). */
export const PHOTO_MS = 5_000;

/**
 * How many photographs pass while one verse stands: long enough to read the verse
 * without hurry, and never fewer than two, so the words stay calm while the
 * pictures change.
 */
export function photosPerVerse(verse: string): number {
  const reading = Math.min(20_000, Math.max(9_000, 6_000 + verse.length * 36));
  return Math.ceil(reading / PHOTO_MS);
}

/**
 * On a phone and on a low screen the longest verses would push the name up over
 * his face, so there only the shorter ones are shown. The same rule stands in
 * app/redesign.css (.asp-v[data-long]).
 */
export const LONG_VERSE = 230;
export const SMALL_SCREEN = "(max-width: 767px), (max-height: 700px)";
