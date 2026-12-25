/**
 * 01-visit-teller.tsx — Counts that the website was opened
 *
 * Stands once in app/layout.tsx and shows nothing. What counts as a visit, and
 * that nothing else is told: app/lib/41-tell.ts.
 */
"use client";

import { useEffect } from "react";
import { tellVisit } from "@/app/lib/41-tell";

export default function VisitTeller() {
  useEffect(tellVisit, []);
  return null;
}
