/**
 * 44-privacy.ts — Who answers for the website, and how long things are kept
 *
 * TODO(owner): before the site opens to everyone, fill in the three values of
 * RESPONSIBLE and let a lawyer read /privacy. Whoever runs a website in Germany
 * has to name a person and an address. An empty value is said plainly on the page.
 */
export const RESPONSIBLE = { name: "", address: "", email: "" };

/** The visit book deletes by the same number: VISITS_KEEP_MONTHS in server/visits/visits.py. */
export const KEPT_MONTHS = 12;
