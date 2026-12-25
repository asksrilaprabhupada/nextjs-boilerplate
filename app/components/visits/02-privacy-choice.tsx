/**
 * 02-privacy-choice.tsx — "Do not save my questions"
 *
 * One button on /privacy. It sets a cookie of our own that says only "keep
 * nothing", and from then on nothing is kept from this browser (mayKeep in
 * app/lib/40-visits.ts). Pressing again takes it away.
 */
"use client";

import { useSyncExternalStore } from "react";
import { PRIVATE_COOKIE } from "@/app/lib/41-tell";

const YEAR = 365 * 24 * 60 * 60;
const listeners = new Set<() => void>();
const watch = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const isPrivate = () => document.cookie.split(/;\s*/).includes(`${PRIVATE_COOKIE}=1`);

export default function PrivacyChoice() {
  const on = useSyncExternalStore(watch, isPrivate, () => false);
  const choose = () => {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${PRIVATE_COOKIE}=1; Path=/; Max-Age=${on ? 0 : YEAR}; SameSite=Lax${secure}`;
    for (const listener of [...listeners]) listener();
  };
  return (
    <div className="asp-privacy-choice">
      <button type="button" className="asp-btn-ghost" aria-pressed={on} onClick={choose}>
        {on ? "✓ Your questions are not saved" : "Do not save my questions"}
      </button>
      <p role="status">{on ? "It holds for this browser. Press again to change it." : ""}</p>
    </div>
  );
}
