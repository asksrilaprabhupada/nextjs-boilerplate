/**
 * 37-doorway-photos.ts — The photographs of the doorway, and how long each stands
 *
 * Two sets: landscape from 768 px up, portrait below. `position` keeps his face
 * in the frame, `grade` is the soft colour laid over the print, and `edge` marks
 * the print with a dark border (it is drawn a little larger, so the border falls
 * outside the frame).
 *
 * `soft` is the same photograph, 48 pixels wide and out of focus (about 250
 * bytes, inside the page). A new photograph first appears in this soft form and
 * then comes into focus, so nothing has to move.
 *
 * No browser and no React here, so the rules can be tested on their own.
 */
export interface DoorwayPhoto {
  src: string;
  soft: string;
  position: string;
  grade: string;
  edge?: boolean;
}

const SOFT = {
  "with-disciples": "UklGRjQBAABXRUJQVlA4ICgBAADwCQCdASowACIAPrVInUmnJCKhNVVYAOAWiUATpm5A4/83a/okDSMiX3ChiTAQqXBX28f7ceaLx4XwzJW4/IlDBHIf+8glMo9DcF+hFgqEx2Pbwd7NW2YAAP5mYOhBKrKb+PYhsZUgA2miJs5S59SaZNky436LpONBseIa+cajFoZ4FBaMsffgBs03cDemMQSX7Onz+7VfSARpUjDMbl90DvIiMcDxugip6kpEY5saXKyhQzG2S9ffqgmFZedBGhweD3B+0GierJXQl41GvguLpOmkOD8h/uHkdcxqsvWjtWrt3A/7tGoDDqnAtiVaaW1pot1+j8rqA9OvsVRwD/JT4MJLhBgZv3tpltiekA/+vuz4XjFS//vsaUtiDofeipjrzHAFnmvAAA==",
  "vrindavan-deities": "UklGRgIBAABXRUJQVlA4IPYAAAAwCACdASowACAAPq1Em0mmI6IhNVgMAMAViWMAv2sACKgTGeqIzUxly/54UByvCZ61tQF7vQYPIDSnJnUjCfiSUvktuurl1qMdAAD+/m3122UgpPZyqny9sVamNJ/Nu7YjNmfE/DG0K8VRqhtSBD3fxDbEczG9Ey6ahi8lvTp3REr86EH6bX86nyP3lw5IzFzv7X8NM0bGNHw/i0IzvOjKe9BPOw0mxDbkHTbzS0dSkz2jUuxrhEfc6jm1TTtl7lKjZVpMWz0wkxebXKpjhcvTtUJ6dIWPPYaQkMkMWMZiRkx0e74fdH1x21hLyuMSPR728RAAAAA=",
  "new-york-1965": "UklGRsQAAABXRUJQVlA4ILgAAABQBwCdASowACIAPplAmEmlpCKhPHn4ALATCWkA0JAlESLKVVYBur/srXdrOEOIv+M2NqquzBu3sNRdpwZ+LtqOgusoAP7zyH8baWwOG5Y3d9vOvmK32KpLz6IF3palqoZQPng2Thi9rwY9JeVFkyIlxvBPbmLvJStYOh7WLqOGeG/o2biL0dBjKaZnplNkApv7+fRXLCh4JBEJXZaHlxlUo0M45MtFiZQCH8gOC9nz/Di8XXOZ9gAA",
  "jaladuta-1965": "UklGRsAAAABXRUJQVlA4ILQAAADQBwCdASowACQAPqlCm0mmI6KhNVgNUMAVCWkAAL8O2GZNDUGM5Ou/94q/KsRDaXkuINVuI+H2jEmMWvW3nPseUm+8U+aRAAD+/HmeHasSK7KUYZR4Wb1TMUg8St5IJm4VU0nldOuhAn5jeSLwjRmJiUpt7wu4dptM+o3euRrmvE0eZvpzSCPXiU6XnGujR+hNBVegQcVB60svEr27TIo+hnsligUqSbpaWc8m/rtxzEAAAAA=",
  "morning-walk": "UklGRuoAAABXRUJQVlA4IN4AAACwBgCdASowABsAPrVSoUynJKMiJWzI4BaJQBOmaL+mAwdx5pCRdRSRlfD33nEdrvIJsmXhbtvTKV6c5Oh8QAD+9lYQdXW4exessFvgaenCp+MbKEj7zNTcHFIQ8oU5SkkiDKMy3hG+t97myPW7JIkRcW7RVmAi0e5OTO92/fBPsWRE8t/K/0wPqGi10CdZG6JW1N1lV3pQVKEZu1xQYsnpDIhpxb7JGkkdFcfutisFhRL3TM/nGFtHDKdd7rEcLSvWL6Ju84wMvm5nAlAocn503GSE/xwzvNe6Rr6AAAA=",
  "folded-hands": "UklGRtoAAABXRUJQVlA4IM4AAADQBwCdASoiADAAPp1AmUmlpCKhONtsALATiWUAuzP3QvMwrZRVdBblQ3QtlrSDk4RGbSp9j9QWdlkOBBX3AZM/hG6rfxhmgAD+9pPnP0iRY4a8fydz1bvcy8bZtB99bDoFPD6mygeuM/q/5W9gi978lLaENgtPrpPttZKN01zFpZIhhJr1KstyLELac1TWq43y6RtFbZ6sts2YRlRHz3LSn7lvQCK5LINsrWNJQTC2if2ZEKtYQzF02TowSc5mdauXKL+yZwbnkQ6nUEOAAA==",
  "lecturing": "UklGRjIBAABXRUJQVlA4ICYBAADwCACdASolADAAPrVSnkunJSKhqrqsAOAWiUAWdnU2MB6sD1X9ksi+zLnv9ph1LOxUCnX3QiOjQ1gGxccVhXCAFGz99qmRRPa4hPRy2fdykAD+/XJ0Nibu+yJhTFQsqkYAhN+zvGvk0Zm90Yf8c3mf9H6zmCtPOvaDX/LrVYSswDKvNtMzWF7f43T8ceMas+cUEpE89t6iYrtmzZN/mZsEd/wnHzoJp7htCI+kseV5HdFfdX5WKkyIA9PyhlW5uCe328zuEas4anlqxNPE/k8kVQTPLIgIj1YvJ5+BhFNetZM7AVMFvLBv7udpekpDRd6jECJ8ldOikCG4sm0UZLuduht+kxSk9C58dk9RacLUKafHh61TtbCeK5ijounUiqxLlScAAAA=",
  "paris": "UklGRgoBAABXRUJQVlA4IP4AAACwCACdASojADAAPq1GnUmmI6MhMdmcAMAViUAVhmaRJXWXjuTapXq6jtTFK4cHcpCscfKjORqTCg/FOX3wpjhrq2cUzrmLxpmZT7lYMQAA/vvemHzAcYsMIkPnEajPqlNS7wnHGfdwQNB7oe9cqbF2H6oUMospPwXp9AP1RCniIRzgdfE3GJO37OLj3Iv3XB2ctp9ychohJ50LqeDaUqa8KM5Tdaz/ADRFtzg0IvhUOV/kkC6gKlrjf+AS9nQq2hoyzHjMHk6Bf7mBG1vGvliAK6WqGnPu54yYNZM0qYdNV8zbzPuPWIczejIzKbZAI4xVTbNpSNoNUpGoLoAAAA==",
} as const;

const WARM = "linear-gradient(165deg, rgba(255,176,90,0.55), rgba(140,70,20,0.45))";
const TEAL = "linear-gradient(180deg, rgba(0,105,125,0.55), rgba(255,140,60,0.45))";
const ROSE = "linear-gradient(170deg, rgba(255,150,175,0.5), rgba(95,45,100,0.5))";
const VIOLET = "linear-gradient(160deg, rgba(139,110,224,0.6), rgba(255,200,120,0.35))";
const SEPIA = "linear-gradient(170deg, rgba(255,222,160,0.6), rgba(255,196,120,0.4))";
const LAMP = "radial-gradient(ellipse 80% 70% at 60% 30%, rgba(255,215,130,0.6), rgba(70,40,15,0.5))";

function photo(name: keyof typeof SOFT, position: string, grade: string, edge = false): DoorwayPhoto {
  return {
    src: `/images/redesign/photos/${name}.webp`,
    soft: `data:image/webp;base64,${SOFT[name]}`,
    position,
    grade,
    edge,
  };
}

/** Computer and iPad. The first one is also named in app/redesign.css. */
export const LANDSCAPE: readonly DoorwayPhoto[] = [
  photo("with-disciples", "center 26%", WARM, true),
  photo("vrindavan-deities", "50% 92%", TEAL),
  photo("new-york-1965", "50% 74%", ROSE),
  photo("jaladuta-1965", "50% 60%", VIOLET),
  photo("morning-walk", "50% 100%", SEPIA),
];

/** Phone. The first one is also named in app/redesign.css. */
export const PORTRAIT: readonly DoorwayPhoto[] = [
  photo("folded-hands", "50% 0%", WARM),
  photo("with-disciples", "66% 20%", TEAL, true),
  photo("lecturing", "55% 10%", ROSE),
  photo("vrindavan-deities", "55% 50%", VIOLET),
  photo("paris", "30% 30%", SEPIA),
  photo("new-york-1965", "30% 50%", LAMP),
];

/**
 * How long a photograph and its verse stand, in milliseconds: long enough to
 * read the verse without hurry, and never so long that the picture seems stuck.
 */
export function standingTime(verse: string): number {
  return Math.min(20_000, Math.max(9_000, 6_000 + verse.length * 36));
}
