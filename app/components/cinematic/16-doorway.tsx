/**
 * 16-doorway.tsx — The doorway (lock screen): photographs of Śrīla Prabhupāda
 *
 * Designs: docs/redesign/designs/Main.dc.html (computer and iPad) and
 * PhoneEntry.dc.html (phone). A full-screen photograph, "Ask" and "Śrīla
 * Prabhupāda" at the bottom centre in a soft light, a thin gold rule, and one
 * verse in small italic with its speaker and source in gold. The photographs
 * keep to the upper part of the screen, so the words never lie over a face.
 * Ivory by day, dark in Warm Evening. No button: a tap or click anywhere (or
 * Enter / Space) opens the site.
 *
 * NOTHING MOVES HERE (the owner, 25 December 2026: the photos went up and down
 * "like a glitch"). Only light changes, that is opacity, never a position or a
 * size. A photograph melts in out of focus and then comes into focus, a warm
 * light passes over it, and its verse follows. Photograph and verse change
 * together, in one rhythm (standingTime in app/lib/37-doorway-photos.ts).
 *
 * Two things used to make it jump, and both are kept out here:
 * - the words were painted before their fonts had arrived, and the whole block
 *   shifted when they did. Now the words appear once the fonts are there;
 * - a photograph took its turn whether it was loaded or not. Now it takes its
 *   turn only when it is loaded; one that does not come is passed over. (The
 *   first one stands out of focus until it is here: that form is in the page.)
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

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import quotesFile from "@/public/data/entrance-quotes.json";
import { LANDSCAPE, PORTRAIT, standingTime, type DoorwayPhoto } from "@/app/lib/37-doorway-photos";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface Verse { text: string; source: string }
const VERSES: readonly Verse[] = (quotesFile as { quotes: Verse[] }).quotes;

/** The words wait this long for their fonts, then they appear anyway. */
const FONTS_AT_MOST_MS = 2500;

function pick(n: number, avoid: readonly number[]): number {
  let i = Math.floor(Math.random() * n);
  let guard = 0;
  while (avoid.includes(i) && guard < 50) {
    i = Math.floor(Math.random() * n);
    guard += 1;
  }
  return i;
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

function Photo({ photo, first, sharp }: { photo: DoorwayPhoto; first: boolean; sharp: boolean }) {
  const edge = photo.edge ? "" : undefined;
  return (
    <div className={`asp-ph${first ? " asp-ph-first" : ""}`} data-sharp={sharp ? "" : undefined}>
      <div className="asp-ph-img" data-edge={edge} style={{ backgroundImage: `url("${photo.soft}")`, backgroundPosition: photo.position }} />
      <div
        className="asp-ph-img asp-ph-sharp"
        data-edge={edge}
        style={{ backgroundImage: first ? undefined : `url("${photo.src}")`, backgroundPosition: photo.position }}
      />
      <div className="asp-ph-grade" style={{ background: photo.grade }} />
    </div>
  );
}

/** What stands on the screen: the photograph, the one under it, and the verse. */
interface Standing {
  turn: number;
  photo: number;
  under: number;
  verse: number;
  recent: readonly number[];
}

export default function Doorway({ onShow, onOpen }: { onShow: () => void; onOpen: () => void }) {
  const [mounted, setMounted] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [wide, setWide] = useState<boolean | null>(null);
  const [wordsReady, setWordsReady] = useState(false);
  const [photoReady, setPhotoReady] = useState(false);
  const [now, setNow] = useState<Standing>({ turn: 0, photo: 0, under: 0, verse: -1, recent: [] });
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

  // The first verse, the first photograph, and the words once their fonts are here.
  useEffect(() => {
    if (!mounted) return;
    let gone = false;
    const isWide = window.matchMedia("(min-width: 768px)").matches;
    const verse = Math.floor(Math.random() * VERSES.length);
    setWide(isWide);
    setNow((n) => ({ ...n, verse, recent: [verse] }));
    void loadPhoto((isWide ? LANDSCAPE : PORTRAIT)[0].src).then((came) => {
      if (!gone && came) setPhotoReady(true);
    });
    const words = () => {
      if (!gone) setWordsReady(true);
    };
    const atMost = window.setTimeout(words, FONTS_AT_MOST_MS);
    void document.fonts.ready.then(words);
    return () => {
      gone = true;
      window.clearTimeout(atMost);
    };
  }, [mounted]);

  // The next photograph and the next verse, together. Under reduced motion the
  // first photograph and the first verse simply stay.
  const { turn, photo, verse } = now;
  useEffect(() => {
    if (!mounted || leaving || wide === null || verse < 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false;
    const photos = wide ? LANDSCAPE : PORTRAIT;
    const stood = new Promise<void>((resolve) => {
      window.setTimeout(resolve, standingTime(VERSES[verse].text));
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
        const words = pick(VERSES.length, n.recent);
        return {
          turn: n.turn + 1,
          photo: next,
          under: n.photo,
          verse: words,
          recent: [...n.recent, words].slice(-12),
        };
      });
    });
    return () => {
      gone = true;
    };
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
    if (!here || turn === 0) return [<Photo key={0} photo={photos[0]} first sharp={here && photoReady} />];
    return [
      <Photo key={turn - 1} photo={photos[now.under]} first={turn === 1} sharp={turn > 1 || photoReady} />,
      <Photo key={turn} photo={photos[photo]} first={false} sharp />,
    ];
  };

  return (
    <div className="asp-door" role="dialog" aria-modal="true" aria-label="Ask Śrīla Prabhupāda">
      <div aria-hidden="true" className="asp-layer" style={{ overflow: "hidden" }}>
        <div className="asp-door-set asp-door-set-L">{set(LANDSCAPE, wide === true)}</div>
        <div className="asp-door-set asp-door-set-P">{set(PORTRAIT, wide === false)}</div>
        {turn > 0 && <div key={turn} className="asp-door-pass" />}
        <div className="asp-door-scrim asp-door-scrim-1" />
        <div className="asp-door-scrim asp-door-scrim-2" />
        <div className="asp-door-scrim asp-door-scrim-3" />
        <div className="asp-door-scrim asp-door-scrim-4" />
        <div className="asp-grain" />
      </div>
      <p className="asp-sr">Photographs of Śrīla Prabhupāda.</p>

      <div className="asp-door-copy" data-ready={wordsReady ? "" : undefined}>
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
        <div className="asp-door-verses" aria-live="off">
          {VERSES.map((v, i) => (
            <div key={`${i}-${v.source}`} className="asp-v" aria-hidden={i === verse ? undefined : true} data-on={i === verse ? "" : undefined}>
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
