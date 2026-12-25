/**
 * 01-visit-teller.tsx — Listens on every page and tells the visit book
 *
 * Stands once in app/layout.tsx and shows nothing. It tells which page was
 * opened, and what was pressed inside an answer (app/lib/41-tell.ts). The answer
 * pages themselves say when an answer is on the screen (app/hooks/04-use-answer-told).
 */
"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { readPress, tellAct, tellPage } from "@/app/lib/41-tell";

export default function VisitTeller() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (last.current === pathname) return;
    // Where somebody came from belongs to the first page only.
    tellPage(pathname, last.current === null ? document.referrer : "");
    last.current = pathname;
  }, [pathname]);

  useEffect(() => {
    // Before the page's own handlers: a fold button is still closed when it is pressed.
    const listen = (event: MouseEvent) => {
      if (event.button > 1 || !(event.target instanceof Element)) return;
      const press = readPress(event.target);
      if (press) tellAct(press.id, press.shelf, press.act, press.nr);
    };
    document.addEventListener("click", listen, true);
    document.addEventListener("auxclick", listen, true); // a source opened with the middle button
    return () => {
      document.removeEventListener("click", listen, true);
      document.removeEventListener("auxclick", listen, true);
    };
  }, []);

  return null;
}
