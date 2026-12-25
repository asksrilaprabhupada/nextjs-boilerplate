/**
 * 27-devotees-drawing.tsx — Two devotees sitting with a tulasī plant
 *
 * A drawing, copied from the approved canvas (docs/redesign/designs/
 * Ask.dc.html). One devotee asks, the other holds a phone and answers; what
 * they say stands above them (24-library-devotees.tsx). They breathe, blink
 * and nod a little (.dv-… in app/ask-home.css), by transform and opacity only.
 */

export default function DevoteesDrawing() {
  return (
    <svg aria-hidden="true" viewBox="20 84 600 302">
      <defs>
        <linearGradient id="dvK" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f5b158" />
          <stop offset="1" stopColor="#dd8628" />
        </linearGradient>
        <linearGradient id="dvD" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3ab4f" />
          <stop offset="1" stopColor="#d97f22" />
        </linearGradient>
        <linearGradient id="dvV" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c67d8" />
          <stop offset="1" stopColor="#4b3b98" />
        </linearGradient>
        <linearGradient id="dvS" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d4925f" />
          <stop offset="1" stopColor="#bd7b4b" />
        </linearGradient>
        <linearGradient id="dvS2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e0a472" />
          <stop offset="1" stopColor="#c98755" />
        </linearGradient>
        <linearGradient id="dvP" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#cf7c45" />
          <stop offset="1" stopColor="#9c5227" />
        </linearGradient>
        <radialGradient id="dvG">
          <stop offset="0" stopColor="#ffdf94" stopOpacity=".75" />
          <stop offset="1" stopColor="#ffdf94" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="dvB">
          <stop offset="0" stopColor="#fbe7bb" />
          <stop offset=".62" stopColor="#f3e2d6" stopOpacity=".85" />
          <stop offset="1" stopColor="#e6dff7" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="320" cy="246" rx="290" ry="170" fill="url(#dvB)" className="dv-ground" />
      <ellipse cx="320" cy="364" rx="282" ry="15" fill="#c9a24b" fillOpacity=".2" />
      <path d="M58 358h228c10 0 10 12 0 12H58c-10 0-10-12 0-12zM356 358h228c10 0 10 12 0 12H356c-10 0-10-12 0-12z" fill="#e9dcc0" />
      <g>
        <path d="M296 322h48l-6 38c-1 5-5 6-9 6h-18c-4 0-8-1-9-6z" fill="url(#dvP)" />
        <rect x="291" y="314" width="58" height="12" rx="5" fill="#c9743f" />
        <path d="M320 316c-1-24 0-44 0-66M320 292c-9-6-16-14-20-24M320 282c9-6 17-14 20-26M320 268c-6-5-10-11-12-19" fill="none" stroke="#5c7a3c" strokeWidth="3" strokeLinecap="round" />
        <g fill="#6f9447">
          <ellipse cx="298" cy="264" rx="7" ry="11" transform="rotate(-34 298 264)" />
          <ellipse cx="343" cy="253" rx="7" ry="11" transform="rotate(30 343 253)" />
          <ellipse cx="306" cy="246" rx="6" ry="10" transform="rotate(-22 306 246)" />
          <ellipse cx="320" cy="240" rx="6.5" ry="12" />
          <ellipse cx="334" cy="272" rx="6" ry="10" transform="rotate(52 334 272)" />
          <ellipse cx="306" cy="284" rx="6" ry="10" transform="rotate(-52 306 284)" />
        </g>
        <g fill="#89b05a">
          <ellipse cx="331" cy="256" rx="5.5" ry="9" transform="rotate(24 331 256)" />
          <ellipse cx="311" cy="262" rx="5" ry="8" transform="rotate(-30 311 262)" />
          <ellipse cx="333" cy="292" rx="5.5" ry="9" transform="rotate(58 333 292)" />
        </g>
      </g>
      <g className="dv-br" style={{ transformOrigin: "170px 360px" }}>
        <path d="M150 226c-9 20-14 50-13 84h70c1-34-4-64-13-84z" fill="url(#dvK)" />
        <path d="M62 342c6-26 36-40 74-40h72c38 0 66 14 72 40 3 15-10 22-30 22H92c-20 0-33-7-30-22z" fill="url(#dvD)" />
        <path d="M98 356c26-6 52-22 76-24 26 2 48 18 72 24" fill="none" stroke="#c9782a" strokeOpacity=".45" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M146 352c5-10 18-13 30-10 10 2 20 6 22 12 1 5-4 8-11 8h-34c-6 0-9-5-7-10z" fill="#c07f4e" />
        <path d="M122 318c-6-46 0-86 26-98 15-6 34-6 48 0 27 12 32 52 26 98-30 10-70 10-100 0z" fill="url(#dvK)" />
        <path d="M150 219c14 26 44 60 73 72 2 10 1 20-1 28-36-14-72-52-88-92 4-4 9-6 16-8z" fill="#fff3d8" fillOpacity=".92" />
        <path d="M141 224c18 38 50 74 82 88" fill="none" stroke="#d9a441" strokeWidth="2.4" />
        <path d="M128 240c-16 14-26 44-24 74 1 10 12 13 20 8 6-22 12-40 16-54z" fill="#e39335" />
        <path d="M106 306c-2 14 4 24 14 26 10 0 14-10 10-20z" fill="#c98556" />
        <path d="M112 318c-8 4-12 14-10 28 2 12 24 12 27 0 2-14-2-24-9-28z" fill="#8a2f3a" />
        <path d="M107 330h17" stroke="#e8cf8f" strokeWidth="2" />
        <path d="M214 240c16 12 26 30 24 46-2 10-14 12-22 4l-28-36z" fill="#eda24a" />
        <path d="M236 284c-8 8-20 4-28-8-10-16-14-34-14-52l13-3c4 14 14 30 27 44 6 7 7 14 2 19z" fill="#eda24a" />
        <path d="M190 222c-3-8-4-16 0-20 4-3 9-2 13 2 5 5 7 12 5 18-5 5-13 5-18 0z" fill="#c98556" />
        <path d="M159 196h27v22c-7 9-20 9-27 0z" fill="#b87849" />
        <path d="M155 214c9 11 27 11 36 0" fill="none" stroke="#f0dfb6" strokeWidth="4" strokeLinecap="round" strokeDasharray=".5 5.6" />
      </g>
      <g className="dv-hd" style={{ transformOrigin: "172px 206px" }}>
        <path d="M142 142c-14-6-22 2-20 14 2 10 12 14 20 10z" fill="#2c1d15" />
        <ellipse cx="140" cy="172" rx="6" ry="9" fill="#b87849" />
        <ellipse cx="206" cy="172" rx="5" ry="8.5" fill="#c07f4e" />
        <path d="M139 160c0-26 15-40 34-40s34 14 34 40c0 30-14 50-33 50-20 0-35-20-35-50z" fill="url(#dvS)" />
        <path d="M139 160c-1-26 14-41 34-41 21 0 35 15 34 40-6-19-18-27-33-27-17 0-29 9-35 28z" fill="#6d4a35" fillOpacity=".55" />
        <path d="M173 134v18M181 134v18" stroke="#fff1cc" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M173 151c0 6 8 6 8 0" fill="none" stroke="#fff1cc" strokeWidth="2.6" />
        <path d="M177 156c3 5 2 10 0 13-2-3-3-8 0-13z" fill="#fff1cc" />
        <path d="M156 153c4-4 9-4 13-1M186 152c4-3 9-3 12 1" fill="none" stroke="#3c281c" strokeWidth="2.6" strokeLinecap="round" />
        <g className="dv-ey" style={{ transformOrigin: "177px 164px" }}>
          <ellipse cx="163.5" cy="164" rx="3.3" ry="4" fill="#2c1d15" />
          <ellipse cx="192.5" cy="164" rx="3.3" ry="4" fill="#2c1d15" />
          <circle cx="164.8" cy="162.5" r="1.1" fill="#fff" />
          <circle cx="193.8" cy="162.5" r="1.1" fill="#fff" />
        </g>
        <path d="M175 176c2 2 5 2 7 0" fill="none" stroke="#8a5434" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M168 188c6 5 14 5 19-1" fill="none" stroke="#7a3b2a" strokeWidth="2.6" strokeLinecap="round" />
        <ellipse cx="156" cy="180" rx="6" ry="4" fill="#e08a62" fillOpacity=".35" />
        <ellipse cx="197" cy="180" rx="5" ry="4" fill="#e08a62" fillOpacity=".35" />
      </g>
      <g className="dv-br dv-l" style={{ transformOrigin: "470px 360px" }}>
        <path d="M428 158c-6 44-22 92-36 124-6 18 4 40 20 48h116c18-8 28-30 22-48-14-32-24-80-28-124z" fill="#4a3a94" />
        <path d="M360 342c6-26 36-40 74-40h72c38 0 66 14 72 40 3 15-10 22-30 22H390c-20 0-33-7-30-22z" fill="url(#dvV)" />
        <path d="M372 353c30 6 60-20 98-20s66 26 98 18" fill="none" stroke="#e0bf74" strokeWidth="4" strokeLinecap="round" />
        <path d="M422 316c-7-46-2-84 24-96 15-6 34-6 48 0 26 12 32 50 26 96-30 10-68 10-98 0z" fill="#f0e4c8" />
        <path d="M498 214c-10 40-40 80-78 98 0 6 1 10 2 14 34 8 72 6 100-4 6-46 4-92-24-108z" fill="url(#dvV)" />
        <path d="M497 215c-10 40-40 80-77 97" fill="none" stroke="#e0bf74" strokeWidth="4.5" />
        <path d="M456 196h27v22c-7 9-20 9-27 0z" fill="#c07d4d" />
        <path d="M452 214c9 11 27 11 36 0" fill="none" stroke="#7d4a2b" strokeWidth="4" strokeLinecap="round" strokeDasharray=".5 5.6" />
      </g>
      <g className="dv-hd dv-l" style={{ transformOrigin: "470px 206px" }}>
        <path d="M428 214c-8-30-10-64 4-86 9-14 23-20 39-20 18 0 32 7 41 22 13 22 9 56 0 84-8 10-20 8-26 0h-34c-6 8-16 10-24 0z" fill="url(#dvV)" />
        <path d="M437 164c0-28 14-42 33-42s34 14 34 42c0 28-14 46-34 46s-33-18-33-46z" fill="#2c1d15" />
        <path d="M438 168c0-22 10-36 30-40 20 4 34 16 34 40 0 26-14 42-33 42-18 0-31-16-31-42z" fill="url(#dvS2)" />
        <path d="M428 214c-8-30-10-64 4-86 9-14 23-20 39-20 18 0 32 7 41 22 13 22 9 56 0 84" fill="none" stroke="#e0bf74" strokeWidth="0" />
        <path d="M437 206c-7-26-8-54 1-70 7-12 18-17 32-17 15 0 26 6 33 18 9 16 7 44 0 69" fill="none" stroke="#e0bf74" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M461 138v14M468 138v14" stroke="#fff1cc" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M461 151c0 5.5 7 5.5 7 0" fill="none" stroke="#fff1cc" strokeWidth="2.4" />
        <path d="M464.5 156c2.6 4 2 9 0 12-2-3-2.6-8 0-12z" fill="#fff1cc" />
        <path d="M444 157c4-4 8-4 12-1M473 156c4-3 9-3 13 1" fill="none" stroke="#3c281c" strokeWidth="2.2" strokeLinecap="round" />
        <g className="dv-ey dv-l" style={{ transformOrigin: "465px 168px" }}>
          <path d="M446 167c3 3.5 8 3.5 11 0M473 167c3 3.5 8 3.5 11 0" fill="none" stroke="#2c1d15" strokeWidth="2.8" strokeLinecap="round" />
        </g>
        <path d="M461 178c2 2 5 2 7 0" fill="none" stroke="#95592f" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M455 189c6 6 14 6 20 0" fill="none" stroke="#8a3340" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="447" cy="181" rx="5.5" ry="4" fill="#e2806a" fillOpacity=".4" />
        <ellipse cx="485" cy="181" rx="6" ry="4" fill="#e2806a" fillOpacity=".4" />
      </g>
      <g className="dv-br dv-l" style={{ transformOrigin: "470px 360px" }}>
        <path d="M430 236c-20 10-36 28-40 46-2 10 8 16 16 10l36-30z" fill="#f0e4c8" />
        <path d="M392 276c-4 8 0 16 10 16 14 0 26-8 36-18l-8-14c-12 6-26 8-38 16z" fill="#cf9161" />
        <path d="M510 238c18 12 28 34 26 52-2 12-16 16-28 12l-50-20 6-18 34 8z" fill="#5b48ae" />
        <path d="M468 262c-14-4-26-2-34 4-4 4 0 8 6 7-6 3-6 9 0 9 8 1 20 2 28 0z" fill="#cf9161" />
      </g>
      <g className="dv-ph" style={{ transformOrigin: "420px 262px" }}>
        <ellipse cx="420" cy="256" rx="62" ry="58" fill="url(#dvG)" />
        <rect x="403" y="228" width="36" height="60" rx="7" transform="rotate(-10 420 258)" fill="#1d1610" stroke="#e0bf74" strokeWidth="2.4" />
        <rect x="408" y="234" width="26" height="48" rx="3" transform="rotate(-10 420 258)" fill="#fdf6e6" />
        <g transform="rotate(-10 420 258)">
          <rect x="411" y="242" width="20" height="7" rx="3.5" fill="#6b57c9" />
          <path d="M412 256h18M412 262h18M412 268h12" stroke="#c9b48a" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </g>
      <path d="M398 282c-3-6 2-11 9-10 6 1 8 7 5 12-5 5-12 4-14-2z" fill="#cf9161" />
      <g transform="translate(268 366)">
        <path d="M-15 0h30c-1 9-8 13-15 13s-14-4-15-13z" fill="#b5793a" />
        <path d="M-15 0h30" stroke="#e8cf8f" strokeWidth="2.4" strokeLinecap="round" />
        <g className="dv-fl" style={{ transformOrigin: "0px 0px", animationDelay: "-1.3s" }}>
          <circle cx="0" cy="-10" r="26" fill="url(#dvG)" />
          <path d="M0-24c6 9 7 14 5 19-2 5-8 5-10 0-2-5-1-10 5-19z" fill="#f5b544" />
          <path d="M0-14c3 4 3 7 2 10-1 2-3 2-4 0-1-3-1-6 2-10z" fill="#fff3cf" />
        </g>
      </g>
      <g transform="translate(372 366)">
        <path d="M-15 0h30c-1 9-8 13-15 13s-14-4-15-13z" fill="#b5793a" />
        <path d="M-15 0h30" stroke="#e8cf8f" strokeWidth="2.4" strokeLinecap="round" />
        <g className="dv-fl" style={{ transformOrigin: "0px 0px", animationDelay: "-3.1s" }}>
          <circle cx="0" cy="-10" r="26" fill="url(#dvG)" />
          <path d="M0-24c6 9 7 14 5 19-2 5-8 5-10 0-2-5-1-10 5-19z" fill="#f5b544" />
          <path d="M0-14c3 4 3 7 2 10-1 2-3 2-4 0-1-3-1-6 2-10z" fill="#fff3cf" />
        </g>
      </g>
    </svg>
  );
}
