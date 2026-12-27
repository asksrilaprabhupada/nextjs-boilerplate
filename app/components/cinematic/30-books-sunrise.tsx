/**
 * 30-books-sunrise.tsx — The total of the previous ācāryas' books, as a sunrise
 *
 * The owner, 27 December 2026: "mention the total books at the top. Keep it
 * cinematic." One small flame stands for every book: 167 flames in five arcs,
 * a rising sun over a horizon, with the number inside it. When it is first seen
 * the number counts up and each book lights its own flame at the moment it is
 * counted. Afterwards the light goes softly outwards through the arcs.
 *
 * Only opacity is animated. Every arc is a drawing of its own, so that the
 * browser can dim it without painting it again. With reduced motion, or without
 * JavaScript, the whole sun simply stands.
 */
"use client";

import { useSeen } from "@/app/hooks/03-use-seen";
import { ACHARYA_VOLUMES } from "./18-books-tab";
import CountUp, { COUNTING_MS } from "./28-count-up";

const INNER_RADIUS = 101;
const BETWEEN_ARCS = 16;
const ARCS = 5;

interface Flame {
  x: number;
  y: number;
  size: number;
  /** The moment the counting number reaches this book. */
  at: number;
}

/** Shares the flames out by the length of each arc, so that they stand equally far apart. */
function sunOf(books: number): Flame[][] {
  const radii = Array.from({ length: ARCS }, (_, i) => INNER_RADIUS + i * BETWEEN_ARCS);
  const whole = radii.reduce((sum, r) => sum + r, 0);
  let reached = 0;
  let placed = 0;
  return radii.map((radius, arc) => {
    reached += radius;
    const count = Math.round((books * reached) / whole) - placed;
    const first = placed + 1;
    placed += count;
    return Array.from({ length: count }, (_, i) => {
      const angle = Math.PI * (1 - (i + 0.5) / count);
      return {
        // Rounded, so that server and browser write the same digits.
        x: Math.round(radius * Math.cos(angle) * 10) / 10,
        y: Math.round(-radius * Math.sin(angle) * 10) / 10,
        size: Math.round((0.86 + arc * 0.07) * 100) / 100,
        // The number runs quickly at first and slower at the end (28-count-up.tsx).
        at: Math.round(COUNTING_MS * (1 - Math.cbrt(1 - (first + i) / books))),
      };
    });
  });
}

export const SUN = sunOf(ACHARYA_VOLUMES);

export default function BooksSunrise() {
  const { ref, waiting } = useSeen<HTMLDivElement>(0.5);
  return (
    <div ref={ref} className="asp-total" data-wait={waiting ? "true" : undefined}>
      <div aria-hidden="true" className="asp-total-sun">
        <span className="asp-total-glow" />
        {SUN.map((arc, i) => (
          <svg key={i} viewBox="-180 -178 360 184" style={{ animationDelay: `${i * 0.9}s` }}>
            {arc.map(({ x, y, size, at }) => (
              <path
                key={at}
                d="M0-5.4c2.4 3 3.3 5 2.3 7.4-.9 2.1-3.7 2.1-4.6 0C-3.3-.4-2.4-2.4 0-5.4z"
                transform={`translate(${x} ${y}) scale(${size})`}
                style={{ transitionDelay: `${at}ms` }}
              />
            ))}
          </svg>
        ))}
      </div>
      <h3>
        <span className="asp-total-n"><CountUp value={ACHARYA_VOLUMES} waiting={waiting} /></span>{" "}
        <span className="asp-total-what">books of the previous ācāryas</span>
      </h3>
    </div>
  );
}
