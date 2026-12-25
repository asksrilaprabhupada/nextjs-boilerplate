/**
 * 26-river-drawing.tsx — The river behind the previous ācāryas' part
 *
 * A drawing, copied from the approved canvas (docs/redesign/designs/
 * Ask.dc.html and PhoneAsk.dc.html): temples on the far bank, the sun just
 * under the edge of the water, and small lamps floating on leaves. One shape
 * for computer and iPad, one for the phone; CSS shows the one that fits. Its
 * colours are classes (.rv-… in app/ask-home.css): sunrise by day, night with
 * stars in Warm Evening. The lamps drift and flicker by transform and opacity
 * only, and rest under reduced motion.
 */

type Star = [x: number, y: number, r: number, opacity: number, delay: number];
type Lamp = [x: number, y: number, size: number, drift: number, flicker: number];

const WIDE_STARS: readonly Star[] = [
  [466, 25, 0.7, 0.29, 3.8], [527, 12, 0.9, 0.27, 3], [101, 17, 1.6, 0.28, 4], [1364, 93, 0.7, 0.57, 2.8], [1406, 11, 0.9, 0.41, 1],
  [170, 48, 0.9, 0.31, 4], [271, 18, 0.7, 0.56, 4.3], [715, 79, 1.2, 0.51, 6.5], [521, 39, 0.9, 0.63, 1.7], [827, 78, 1.2, 0.65, 2],
  [1411, 21, 1.6, 0.34, 2.4], [1344, 64, 0.7, 0.67, 4], [1261, 48, 1.2, 0.58, 4.1], [657, 123, 1.2, 0.51, 4.6], [87, 103, 1.6, 0.41, 2.7],
  [963, 7, 1.6, 0.45, 4.3], [711, 35, 1.2, 0.32, 1.7], [563, 127, 0.7, 0.34, 2.8], [400, 23, 1.6, 0.73, 1.9], [598, 55, 1.6, 0.78, 1.1],
  [254, 37, 0.9, 0.26, 5.8], [263, 44, 0.9, 0.48, 2.6], [816, 139, 0.7, 0.5, 6.1], [1371, 100, 1.6, 0.47, 2.8], [693, 61, 0.9, 0.29, 1.5],
  [234, 52, 0.7, 0.31, 4], [773, 138, 0.7, 0.29, 1.5], [542, 94, 1.2, 0.58, 3.3], [166, 73, 1.6, 0.51, 2.2], [208, 110, 1.2, 0.51, 4.8],
  [744, 33, 1.2, 0.33, 3.8], [39, 79, 0.7, 0.63, 1.8], [528, 28, 0.9, 0.54, 5.5], [475, 36, 0.9, 0.69, 5.7], [1065, 36, 1.6, 0.45, 0.2],
  [40, 44, 1.2, 0.36, 4.2], [496, 119, 1.2, 0.78, 2.6], [317, 36, 0.9, 0.44, 3.4], [1419, 90, 0.7, 0.51, 4.6], [1151, 16, 0.7, 0.75, 5.5],
  [1080, 72, 0.9, 0.49, 4.5], [125, 138, 1.6, 0.5, 5.2], [122, 27, 0.9, 0.27, 4.1], [670, 97, 1.6, 0.61, 2.5], [790, 23, 0.7, 0.69, 5.1],
  [148, 110, 0.9, 0.49, 6.1],
];
const WIDE_LAMPS: readonly Lamp[] = [
  [219, 249, 0.27, 11.6, 0.8], [1056, 254, 0.29, 3.5, 1.2], [539, 262, 0.32, 3.4, 2.3],
  [1375, 270, 0.37, 3.6, 1.7], [858, 279, 0.42, 1.8, 3.6], [341, 289, 0.47, 5, 1.8],
  [1178, 300, 0.53, 8.2, 3.6], [286, 311, 0.6, 5.9, 3.7], [143, 323, 0.67, 7, 2.1],
  [1354, 335, 0.74, 7.3, 0.1], [88, 348, 0.82, 6.2, 0.7], [1299, 361, 0.9, 0.1, 3.2],
  [1157, 374, 0.98, 2.4, 1.9], [265, 388, 1.07, 10.2, 2.2], [1102, 403, 1.16, 4.6, 2.1],
];
const PHONE_STARS: readonly Star[] = [
  [121, 16, 0.7, 0.29, 3.8], [137, 9, 0.9, 0.27, 3], [26, 11, 1.6, 0.28, 4], [355, 55, 0.7, 0.57, 2.8], [366, 8, 0.9, 0.41, 1],
  [44, 29, 0.9, 0.31, 4], [70, 12, 0.7, 0.56, 4.3], [186, 47, 1.2, 0.51, 6.5], [136, 24, 0.9, 0.63, 1.7], [215, 47, 1.2, 0.65, 2],
  [368, 14, 1.6, 0.34, 2.4], [350, 38, 0.7, 0.67, 4], [328, 30, 1.2, 0.58, 4.1], [171, 73, 1.2, 0.51, 4.6], [23, 61, 1.6, 0.41, 2.7],
  [251, 6, 1.6, 0.45, 4.3],
];
const PHONE_LAMPS: readonly Lamp[] = [
  [57, 147, 0.17, 6.9, 0.9], [275, 157, 0.21, 4, 3], [140, 170, 0.26, 5.6, 3.7],
  [358, 186, 0.33, 7, 0.7], [223, 203, 0.41, 5.6, 1.1], [89, 221, 0.5, 1.9, 1.7],
  [307, 241, 0.59, 7.7, 2.8], [172, 262, 0.7, 13.8, 2.7],
];

function Stars({ list }: { list: readonly Star[] }) {
  return (
    <g className="rv-stars">
      {list.map(([x, y, r, opacity, delay], i) => (
        <circle key={i} className="rv-s" cx={x} cy={y} r={r} fill="#fff3d6" fillOpacity={opacity} style={{ animationDelay: `-${delay}s` }} />
      ))}
    </g>
  );
}

/** A small clay lamp on the water, with its light under it. */
function Lamps({ list, glow }: { list: readonly Lamp[]; glow: string }) {
  return list.map(([x, y, size, drift, flicker], i) => (
    <g key={i} transform={`translate(${x} ${y}) scale(${size})`}>
      <g className="rv-l" style={{ animationDelay: `-${drift}s` }}>
        <g fill="#ffcf78">
          <ellipse cx="0" cy="21" rx="15" ry="1.8" fillOpacity=".42" />
          <ellipse cx="1.5" cy="27" rx="10" ry="1.5" fillOpacity=".3" />
          <ellipse cx="-1" cy="33" rx="6.5" ry="1.3" fillOpacity=".2" />
          <ellipse cx="0" cy="39" rx="3.5" ry="1.1" fillOpacity=".12" />
        </g>
        <circle cx="0" cy="-12" r="44" fill={`url(#${glow})`} />
        <path d="M-20 0h40c-1 9-10 13-20 13S-19 9-20 0z" fill="#7a5626" />
        <path d="M-20 0h40" stroke="#e8cf8f" strokeWidth="2" strokeLinecap="round" />
        <g className="dv-fl" style={{ transformOrigin: "0px 0px", animationDelay: `-${flicker}s` }}>
          <path d="M0-27c7 10 8 16 5.5 22-2 5-9 5-11 0-2.5-6-1.5-12 5.5-22z" fill="#f3b44c" />
          <path d="M0-15c3 4 4 7 2.5 11-1 2.5-4 2.5-5 0-1.5-4-.5-7 2.5-11z" fill="#fff3cf" />
        </g>
      </g>
    </g>
  ));
}

export default function RiverDrawing() {
  return (
    <div aria-hidden="true" className="asp-river-water">
      <svg className="rv-wide" viewBox="0 0 1440 470" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="rvwT" x1="0" y1="0" x2="0" y2="1">
            <stop className="rv-t0" offset="0" />
            <stop className="rv-t1" offset="1" />
          </linearGradient>
          <linearGradient id="rvwW" x1="0" y1="0" x2="0" y2="1">
            <stop className="rv-w0" offset="0" />
            <stop className="rv-w1" offset=".3" />
            <stop className="rv-w2" offset="1" />
          </linearGradient>
          <radialGradient id="rvwH">
            <stop className="rv-h0" offset="0" />
            <stop className="rv-h1" offset=".5" />
            <stop className="rv-h2" offset="1" />
          </radialGradient>
          <radialGradient id="rvwG">
            <stop className="rv-g0" offset="0" />
            <stop className="rv-g1" offset="1" />
          </radialGradient>
        </defs>
        <Stars list={WIDE_STARS} />
        <ellipse cx="720" cy="235" rx="893" ry="169" fill="url(#rvwH)" />
        <g fill="url(#rvwT)">
          <path d="M107 236C108 182 121 142 138 127L138 122C133 120 140 116 144 105C148 116 155 120 150 122L150 127C167 142 180 182 181 236ZM186 236C186 203 195 178 205 169L205 166C202 164 206 162 209 155C211 162 216 164 212 166L212 169C223 178 231 203 232 236ZM66 236C67 209 74 189 83 181L83 179C80 178 84 176 86 171C88 176 92 178 90 179L90 181C99 189 106 209 106 236ZM1123 236C1124 195 1134 164 1147 152L1147 149C1143 147 1149 144 1152 136C1155 144 1161 147 1157 149L1157 152C1170 164 1180 195 1181 236ZM1178 236C1179 168 1195 119 1217 100L1217 94C1210 90 1219 86 1224 72C1229 86 1238 90 1231 94L1231 100C1253 119 1269 168 1270 236ZM1275 236C1276 196 1286 166 1299 154L1299 150C1295 149 1300 146 1303 138C1306 146 1312 149 1308 150L1308 154C1321 166 1331 196 1331 236ZM1355 236C1356 210 1363 191 1372 183L1372 181C1369 180 1373 178 1375 173C1377 178 1381 180 1378 181L1378 183C1388 191 1395 210 1395 236Z" />
          <ellipse cx="14" cy="230" rx="70" ry="26" />
          <ellipse cx="288" cy="230" rx="60" ry="18" />
          <ellipse cx="389" cy="230" rx="44" ry="12" />
          <ellipse cx="1037" cy="230" rx="50" ry="14" />
          <ellipse cx="1102" cy="230" rx="40" ry="22" />
          <ellipse cx="1440" cy="230" rx="60" ry="24" />
          <ellipse cx="475" cy="230" rx="30" ry="8" />
          <ellipse cx="965" cy="230" rx="30" ry="9" />
        </g>
        <rect x="0" y="235" width="1440" height="235" fill="url(#rvwW)" />
        <ellipse cx="720" cy="238" rx="490" ry="42" fill="url(#rvwH)" />
        <path d="M0 235h1440" className="rv-edge" />
        <path className="rv-lines" strokeLinecap="round" d="M752 254h98M202 254h76M376 254h48M1017 254h71M760 263h96M1189 263h64M822 263h71M699 263h89M626 277h73M657 277h114M928 277h108M1225 277h46M757 291h114M1100 291h34M221 291h64M161 291h44M161 308h87M1032 308h110M261 308h92M880 308h34M1153 329h117M341 329h115M559 329h69M1284 329h103M270 352h63M703 352h54M312 352h52M956 352h22M750 376h64M94 376h53M836 376h71M151 376h119M1037 400h117M200 400h47M120 400h98M403 400h33M589 428h111M1074 428h46M255 428h112M770 428h90" />
        <Lamps list={WIDE_LAMPS} glow="rvwG" />
      </svg>
      <svg className="rv-phone" viewBox="0 0 375 300" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="rvpT" x1="0" y1="0" x2="0" y2="1">
            <stop className="rv-t0" offset="0" />
            <stop className="rv-t1" offset="1" />
          </linearGradient>
          <linearGradient id="rvpW" x1="0" y1="0" x2="0" y2="1">
            <stop className="rv-w0" offset="0" />
            <stop className="rv-w1" offset=".3" />
            <stop className="rv-w2" offset="1" />
          </linearGradient>
          <radialGradient id="rvpH">
            <stop className="rv-h0" offset="0" />
            <stop className="rv-h1" offset=".5" />
            <stop className="rv-h2" offset="1" />
          </radialGradient>
          <radialGradient id="rvpG">
            <stop className="rv-g0" offset="0" />
            <stop className="rv-g1" offset="1" />
          </radialGradient>
        </defs>
        <Stars list={PHONE_STARS} />
        <ellipse cx="188" cy="138" rx="232" ry="108" fill="url(#rvpH)" />
        <g fill="url(#rvpT)">
          <path d="M10 139C11 113 18 94 27 86L27 84C24 83 28 81 30 76C32 81 36 83 33 84L33 86C42 94 49 113 50 139ZM63 139C64 123 68 112 73 107L73 106C72 105 74 104 75 101C76 104 78 105 77 106L77 107C82 112 86 123 87 139ZM293 139C293 109 301 86 311 77L311 75C308 73 313 71 315 65C317 71 322 73 319 75L319 77C329 86 337 109 337 139ZM349 139C349 120 355 106 361 100L361 99C359 98 362 97 364 93C365 97 368 98 366 99L366 100C373 106 378 120 379 139Z" />
          <ellipse cx="4" cy="136" rx="32" ry="12" />
          <ellipse cx="75" cy="136" rx="28" ry="8" />
          <ellipse cx="101" cy="136" rx="20" ry="6" />
          <ellipse cx="270" cy="136" rx="23" ry="6" />
          <ellipse cx="287" cy="136" rx="18" ry="10" />
          <ellipse cx="375" cy="136" rx="28" ry="11" />
          <ellipse cx="124" cy="136" rx="14" ry="4" />
          <ellipse cx="251" cy="136" rx="14" ry="4" />
        </g>
        <rect x="0" y="138" width="375" height="162" fill="url(#rvpW)" />
        <ellipse cx="188" cy="141" rx="128" ry="27" fill="url(#rvpH)" />
        <path d="M0 138h375" className="rv-edge" />
        <path className="rv-lines" strokeLinecap="round" d="M140 151h20M45 151h16M229 157h10M284 157h18M109 167h16M189 167h37M120 177h15M293 177h53M228 188h43M164 188h49M322 203h41M197 203h28M144 219h31M146 219h18M333 235h29M54 235h37M51 251h35M190 251h53M214 271h12M85 271h27" />
        <Lamps list={PHONE_LAMPS} glow="rvpG" />
      </svg>
    </div>
  );
}
