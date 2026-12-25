/**
 * privacy/page.tsx — What this website keeps, in plain words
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
  description: "What this website keeps of your visit, for how long, and how to switch it off.",
};

const { name, address, email } = RESPONSIBLE;

export default function Privacy() {
  return (
    <div className="asp-page">
      <SiteHeader />
      <main className="asp-privacy">
        <h1>What we keep</h1>
        <p className="asp-privacy-lead">
          Your question and the answer you were shown are saved, without your name, so that the answers can be checked and made better.
          There is no account, no advertising, and no cookie that follows you.
        </p>
        <p>Please do not write names or private matters into a question.</p>

        <h2>What is saved</h2>
        <ul>
          <li>your question, and the passages you were shown</li>
          <li>what you did with them: read, opened, or copied a passage</li>
          <li>the pages you opened, and when</li>
          <li>your country and the kind of device, for example “Germany” and “Phone · Android”</li>
          <li>the name of the website you came from, if your browser tells it</li>
        </ul>

        <h2>What is not saved</h2>
        <ul>
          <li>your name or your e-mail address</li>
          <li>your internet address. Our server only uses it to count visitors: it mixes it with a secret that is thrown away every night, so nobody can tell tomorrow that it was you</li>
          <li>the recording when you ask by voice</li>
        </ul>

        <h2>How long, and where</h2>
        <p>
          On our own server in Germany, for {KEPT_MONTHS} months. Then it is deleted. A backup copy can live up to a month longer.
        </p>

        <h2>Who else receives your question</h2>
        <p>
          To find passages, the words of your question, without your internet address, are sent to three services: Google corrects the spelling and picks topics,
          Voyage AI compares meanings, and Cohere puts the passages in order. The website itself runs at Vercel, which sees
          your internet address, as every website host does. If our own listener for spoken questions is not available, your browser&apos;s own one is used.
        </p>

        <h2>Your choice</h2>
        <p>If your browser says “do not track”, nothing is saved. You can also switch it off here:</p>
        <PrivacyChoice />
        <p>
          You may ask us what is saved, and ask us to delete it. As we do not know who asked a question, please tell us the question and the day.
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
