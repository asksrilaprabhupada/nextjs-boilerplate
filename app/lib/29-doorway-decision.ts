/**
 * 29-doorway-decision.ts — Show the doorway, or skip it, before the first paint,
 * and have its photograph and its words there at once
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
 *
 * The arrival runs right after it, long before the page's own scripts are awake
 * (on a slow phone they take a second more). It asks for the first photograph
 * before everything else, and for the letters of the words, and says when they
 * are here: <html data-door-photo> and <html data-door-words>. The words wait for
 * their letters so that they never shift; after 2.5 seconds they come anyway.
 * (Only the font itself is asked for, the first name in its list: the second is a
 * stand-in many phones do not have, and asking for that one fails at once.)
 */
import { LANDSCAPE, PORTRAIT } from "./37-doorway-photos";

export const DOORWAY_DECISION_SCRIPT = `(function(){try{if(location.pathname!=='/')return;var s=new URLSearchParams(location.search).get('entrance')==='0'?'skip':'show';document.documentElement.setAttribute('data-door',s)}catch(e){}})();`;

export const DOORWAY_ARRIVAL_SCRIPT = `(function(){var d=document.documentElement;if(d.getAttribute('data-door')!=='show')return;var photo=function(){d.setAttribute('data-door-photo','')},words=function(){d.setAttribute('data-door-words','')};setTimeout(words,2500);try{var i=new Image();i.fetchPriority='high';i.onload=function(){i.decode().then(photo,photo)};i.src=matchMedia('(min-width:768px)').matches?'${LANDSCAPE[0].src}':'${PORTRAIT[0].src}';var s=getComputedStyle(d),name=function(v){return s.getPropertyValue(v).split(',')[0]},a=name('--font-display'),b=name('--font-body');Promise.all(['600 40px '+a,'italic 500 28px '+a,'italic 16px '+a,'600 12px '+b].map(function(f){return document.fonts.load(f).catch(function(){})})).then(words)}catch(e){words()}})();`;
