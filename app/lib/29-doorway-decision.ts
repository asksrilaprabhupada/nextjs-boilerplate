/**
 * 29-doorway-decision.ts — Show the doorway, or skip it, before the first paint
 *
 * The doorway (components/cinematic/16-doorway.tsx) shows every time somebody
 * arrives at the website's front page "/" (the owner, 25 December 2026; before
 * that it came once a day). Every link home from inside the website carries
 * `?entrance=0`, which skips it, so nobody meets it twice in one visit.
 *
 * The decision runs as an inline script in app/layout.tsx, before any page
 * content is parsed, and is written to <html data-door="show" | "skip">;
 * app/redesign.css hides the doorway unless it says "show". So a skipped
 * doorway never flashes and never loads a photo.
 */
export const DOORWAY_DECISION_SCRIPT = `(function(){try{if(location.pathname!=='/')return;var s=new URLSearchParams(location.search).get('entrance')==='0'?'skip':'show';document.documentElement.setAttribute('data-door',s)}catch(e){}})();`;
