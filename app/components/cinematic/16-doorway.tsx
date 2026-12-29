/**
 * 16-doorway.tsx — The doorway (lock screen): photographs of Śrīla Prabhupāda
 *
 * Designs: docs/redesign/designs/Main.dc.html (computer and iPad) and
 * PhoneEntry.dc.html (phone). A full-screen photograph, "Ask" and "Śrīla
 * Prabhupāda" at the bottom centre in a soft light, a thin gold rule, and one
 * verse in small italic with its speaker and source in gold. Ivory by day, dark
 * in Warm Evening. No button: a tap or click anywhere (or Enter / Space) opens
 * the site.
 *
 * HIS WHOLE HEAD IS ALWAYS SEEN, on every screen, above the words. Each
 * photograph says where his head is (app/lib/37-doorway-photos.ts), and the style
 * sheet works out its size and place from that and from the screen's own width
 * and height (.asp-ph-fit in app/redesign.css; tests/e2e/doorway.spec.ts).
 *
 * NOTHING MOVES HERE (the owner, 25 December 2026: the photos went up and down
 * "like a glitch"). Only light changes, that is opacity, never a position or a
 * size. Every five seconds the next photograph melts in over the one before. A
 * verse stands while two to four of them pass, long enough to be read, and
 * changes together with one of them.
 *
 * Two things used to make it jump, and both are kept out here:
 * - the words were painted before their fonts had arrived, and the whole block
 *   shifted when they did. Now the words appear once the fonts are there
 *   (<html data-door-words>, written by app/lib/29-doorway-decision.ts);
 * - a photograph took its turn whether it was loaded or not. Now it takes its
 *   turn only when it is loaded; one that does not come is passed over. (The
 *   first one stands out of focus until it is here: that form is in the page.)
 *
 * IT IS THERE AT ONCE (the owner, the same day: it "takes too much time to
 * load"). The first photograph and the letters are asked for before anything
 * else, by the same small script, and nothing of the arrival waits for this
 * component to wake up, except which verse it is. The first fades are short; the
 * slow ones are for the photographs that follow.
 *
 * Photos: the landscape set from 768 px up, the portrait set below. The first
 * photo of each set comes from a width-specific CSS rule, so a phone never
 * downloads the landscape photo (and the reverse); each following one is
 * fetched while the one before it stands. Never more than two are in the page.
 *
 * Verses: public/data/entrance-quotes.json, at random, never one of the last 12.
 *
 * When it shows: app/lib/29-doorway-decision.ts, before the first paint, in
 * <html data-door>. A skipped doorway never flashes and never loads.
 */
"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import quotesFile from "@/public/data/entrance-quotes.json";
import {
  LANDSCAPE,
  LONG_VERSE,
  PHOTO_MS,
  PORTRAIT,
  SMALL_SCREEN,
  photosPerVerse,
  type DoorwayPhoto,
} from "@/app/lib/37-doorway-photos";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface Verse { text: string; source: string }
const VERSES: readonly Verse[] = (quotesFile as { quotes: Verse[] }).quotes;

/** A verse at random, not one of the last shown, and none too long for this screen. */
function pickVerse(recent: readonly number[]): number {
  const small = window.matchMedia(SMALL_SCREEN).matches;
  const fits = VERSES.map((_, i) => i).filter((i) => !small || VERSES[i].text.length <= LONG_VERSE);
  const fresh = fits.filter((i) => !recent.includes(i));
  const from = fresh.length > 0 ? fresh : fits;
  return from[Math.floor(Math.random() * from.length)];
}

/** Resolves when the photograph can be drawn at once; false when it never came. */
function loadPhoto(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => image.decode().then(() => resolve(true), () => resolve(true));
    image.onerror = () => resolve(false);
    image.src = src;
  });
}

/** A photograph in its colours: out of focus, and with its file, sharp over that. */
function Print({ photo, sharp }: { photo: DoorwayPhoto; sharp?: ReactNode }) {
  const soft = { backgroundImage: `url("${photo.soft}")` };
  const { x, top, chin } = photo.head;
  const place = { "--shape": photo.shape, "--head-x": x, "--head-top": top, "--head-chin": chin } as CSSProperties;
  return (
    <>
      <div className="asp-ph-back" style={soft} />
      <div className="asp-ph-fit" style={place}>
        <div className="asp-ph-img" style={soft} />
        {sharp}
      </div>
      <div className="asp-ph-grade" style={{ background: photo.grade }} />
    </>
  );
}

/** The first one stands out of focus, and the sharp one melts in over it as a
 *  whole: a fade in the middle of it would cost twice the memory. */
function Photo({ photo, first }: { photo: DoorwayPhoto; first: boolean }) {
  if (first) {
    return (
      <div className="asp-ph asp-ph-first">
        <Print photo={photo} />
        <div className="asp-ph-sharp"><Print photo={photo} sharp={<div className="asp-ph-img asp-ph-file" />} /></div>
      </div>
    );
  }
  return (
    <div className="asp-ph">
      <Print photo={photo} sharp={<div className="asp-ph-img" style={{ backgroundImage: `url("${photo.src}")` }} />} />
    </div>
  );
}

/** What stands on the screen: the photograph, the one under it, and the verse
 *  with the number of photographs it still stands for. */
interface Standing {
  turn: number;
  photo: number;
  under: number;
  verse: number;
  left: number;
  recent: readonly number[];
}

export default function Doorway({ onShow, onOpen }: { onShow: () => void; onOpen: () => void }) {
  const [mounted, setMounted] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [wide, setWide] = useState<boolean | null>(null);
  const [now, setNow] = useState<Standing>({ turn: 0, photo: 0, under: 0, verse: -1, left: 0, recent: [] });
  const hitRef = useRef<HTMLButtonElement>(null);
  const openedRef = useRef(false);

  const open = useCallback(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    const root = document.documentElement;
    root.setAttribute("data-door", "leaving");
    setLeaving(true);
    onOpen();
    window.setTimeout(() => {
      root.setAttribute("data-door", "open");
      setMounted(false);
    }, 900);
  }, [onOpen]);

  // Skipped before paint (or reached by in-app navigation, where the inline
  // script does not run)? Then CSS already hides it: unmount before paint.
  useIsomorphicLayoutEffect(() => {
    if (document.documentElement.getAttribute("data-door") !== "show") {
      openedRef.current = true;
      setMounted(false);
      onOpen();
      return;
    }
    onShow();
    hitRef.current?.focus({ preventScroll: true });
  }, [onOpen, onShow]);

  // The first verse, and which of the two sets this screen shows.
  useEffect(() => {
    if (!mounted) return;
    const verse = pickVerse([]);
    setWide(window.matchMedia("(min-width: 768px)").matches);
    setNow((n) => ({ ...n, verse, left: photosPerVerse(VERSES[verse].text), recent: [verse] }));
  }, [mounted]);

  // The next photograph, and the next verse with it when the one that stands has
  // had its time. Under reduced motion the first ones simply stay.
  const { turn, photo, verse } = now;
  useEffect(() => {
    if (!mounted || leaving || wide === null || verse < 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false;
    const photos = wide ? LANDSCAPE : PORTRAIT;
    const stood = new Promise<void>((resolve) => {
      window.setTimeout(resolve, PHOTO_MS);
    });
    const nextPhoto = (async () => {
      for (let step = 1; step < photos.length; step += 1) {
        const candidate = (photo + step) % photos.length;
        if (await loadPhoto(photos[candidate].src)) return candidate;
        if (gone) return photo;
      }
      return photo;
    })();
    void Promise.all([nextPhoto, stood]).then(([next]) => {
      if (gone) return;
      setNow((n) => {
        const photos = { turn: n.turn + 1, photo: next, under: n.photo };
        if (n.left > 1) return { ...n, ...photos, left: n.left - 1 };
        const words = pickVerse(n.recent);
        return { ...photos, verse: words, left: photosPerVerse(VERSES[words].text), recent: [...n.recent, words].slice(-12) };
      });
    });
    return () => {
      gone = true;
    };
    // `verse` only says that the first one is chosen.
  }, [mounted, leaving, wide, turn, photo, verse]);

  // Enter or Space opens the site even when focus is elsewhere.
  useEffect(() => {
    if (!mounted || leaving) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      if (document.documentElement.getAttribute("data-door") !== "show") return;
      event.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mounted, leaving, open]);

  if (!mounted) return null;

  // Always a list with keys, so the photograph that stands is never drawn anew.
  // Until the width is known both sets hold their first photo; CSS shows one.
  const set = (photos: readonly DoorwayPhoto[], here: boolean) => {
    if (!here || turn === 0) return [<Photo key={0} photo={photos[0]} first />];
    return [
      <Photo key={turn - 1} photo={photos[now.under]} first={turn === 1} />,
      <Photo key={turn} photo={photos[photo]} first={false} />,
    ];
  };

  return (
    <div className="asp-door" role="dialog" aria-modal="true" aria-label="Ask Śrīla Prabhupāda">
      <div aria-hidden="true" className="asp-layer" style={{ overflow: "hidden" }}>
        <div className="asp-door-set asp-door-set-L">{set(LANDSCAPE, wide === true)}</div>
        <div className="asp-door-set asp-door-set-P">{set(PORTRAIT, wide === false)}</div>
        {/* Two still veils, then the light that breathes: see "as few full-screen
            layers as possible" in app/redesign.css. */}
        <div className="asp-door-scrim asp-door-scrim-1" />
        <div className="asp-door-scrim asp-door-scrim-2" />
        <div className="asp-door-scrim asp-door-scrim-3" />
        <div className="asp-grain" />
      </div>
      <p className="asp-sr">Photographs of Śrīla Prabhupāda.</p>

      <div className="asp-door-copy">
        <div aria-hidden="true" className="asp-door-light"><span /></div>
        <div style={{ padding: "2px 0" }}>
          <p className="asp-door-ask">Ask</p>
        </div>
        <div style={{ padding: "6px 0 8px" }}>
          <h1 className="asp-door-title" data-text="Śrīla Prabhupāda">Śrīla Prabhupāda</h1>
        </div>
        <div aria-hidden="true" className="asp-door-rule" />
        {/* Every verse lies here, one over the other, so the tallest sets the
            height and the name above never shifts when the verse changes. */}
        <div className="asp-door-verses" aria-live="off" data-first={turn === 0 ? "" : undefined}>
          {VERSES.map((v, i) => (
            <div key={`${i}-${v.source}`} className="asp-v" data-long={v.text.length > LONG_VERSE ? "" : undefined} aria-hidden={i === verse ? undefined : true} data-on={i === verse ? "" : undefined}>
              <p className="asp-v-text">{v.text}</p>
              <p className="asp-v-src">— {v.source}</p>
            </div>
          ))}
        </div>
      </div>

      <button ref={hitRef} type="button" className="asp-hit" aria-label="Open Ask Śrīla Prabhupāda" onClick={open} />
    </div>
  );
}
