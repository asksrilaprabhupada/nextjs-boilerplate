/**
 * review/page.tsx — The owner's review page (private)
 *
 * The page itself holds nothing: everything it shows comes through /api/review
 * after the password. It is in no list and no search engine.
 */
import type { Metadata } from "next";
import { Suspense } from "react";
import ReviewPage from "../components/review/01-review-page";
import "../review.css";

export const metadata: Metadata = {
  title: "Questions and answers",
  robots: { index: false, follow: false },
};

export default function Review() {
  return (
    <Suspense>
      <ReviewPage />
    </Suspense>
  );
}
