/**
 * privacy/page.tsx — What this website saves, in plain words
 *
 * First the owner's own words and the button to say no, then the facts in short
 * (the owner, 25 December 2026: say that questions and answers are saved to develop
 * this further, and no long page). A website open to everyone has to say this.
 *
 * It says what the code does and nothing else: whoever changes what is kept
 * (app/lib/40-visits.ts, 42-keep-answers.ts, server/visits) or which service gets
 * the question (app/lib/search-v2) changes this page too. It is a plain
 * description, not a lawyer's text; the owner's name and a lawyer's look are
 * still needed before the site opens to everyone (app/lib/44-privacy.ts).
 */
import type { Metadata } from "next";
import SiteHeader from "../components/cinematic/11-site-header";
import SiteFooter from "../components/cinematic/12-site-footer";
import PrivacyChoice from "../components/visits/02-privacy-choice";
import { KEPT_MONTHS, RESPONSIBLE } from "../lib/44-privacy";
import "../privacy.css";

export const metadata: Metadata = {
  title: "Privacy — Ask Śrīla Prabhupāda",
  description: "What this website saves, for how long, and how to switch it off.",
};

const { name, address, email } = RESPONSIBLE;

export default function Privacy() {
  return (
    <div className="asp-page">
      <SiteHeader />
      <main className="asp-privacy">
        <h1>What we save</h1>
        <p className="asp-privacy-lead">
          We save the questions that are asked here and the answers that are shown, so that we can develop this website further.
          We do not save who asked.
        </p>
        <p>
          If you are uncomfortable with that, press this button, and your questions are not saved. You are also free not to use
          this website.
        </p>
        <PrivacyChoice />

        <h2>In short</h2>
        <ul>
          <li>
            <strong>Saved:</strong> the question with its topics and its time, the answer, and one number a day: how often this website was
            opened.
          </li>
          <li>
            <strong>Not saved:</strong> your name, your internet address, your device, what you read or press, and your voice. So please do
            not write names or private matters into a question.
          </li>
          <li>
            <strong>Where and how long:</strong> on our own server in Germany, for {KEPT_MONTHS} months. A backup copy can live up to a
            month longer.
          </li>
          <li>
            <strong>Who helps with a search:</strong>{" "}
            Google, Voyage AI and Cohere receive the words of your question, without your internet
            address. Vercel runs this website and sees your internet address, as every website host does. If our own listener for spoken
            questions is not available, your browser&apos;s own one is used.
          </li>
          <li>
            <strong>Your rights:</strong> you may ask what is saved and have it deleted; please tell us the question and the day, because we
            do not know who asked it. You may also complain to a data protection authority.
          </li>
        </ul>
        <p>
          Nothing here follows you, so a browser&apos;s “do not track” setting changes nothing. The button above does.
        </p>

        <h2>Who is responsible</h2>
        {name && address && email ? (
          <p>{name}<br />{address}<br /><a href={`mailto:${email}`}>{email}</a></p>
        ) : (
          <p>The name and address will stand here before this website opens to everyone.</p>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
