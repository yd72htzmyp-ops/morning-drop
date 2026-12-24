/* Zest, the mascot: a seriously ripped lime with a headband and trainers, drawn from scratch.
   Faces and headgear are drawn at full size and scaled down onto his shoulders (HEAD).
   mascot(mood) returns an SVG string; css/styles.css animates its parts.
   Moods: happy, party, focus, sweaty, sleepy, sad, sick. */
const INK = '#0d0d0d', LIME = '#d4ff3a', SHADE = '#a9d11f', CUT = '#6f8c10', WHITE = '#fff';
const HEAD = 'translate(42 -9) scale(.58)';
const line = (d, w = 6, color = INK) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const openEyes = `<g class="blink"><ellipse cx="80" cy="104" rx="8" ry="12" fill="${INK}"/><ellipse cx="120" cy="104" rx="8" ry="12" fill="${INK}"/>
  <circle cx="83" cy="99" r="3" fill="${WHITE}"/><circle cx="123" cy="99" r="3" fill="${WHITE}"/></g>`;
const smile = line('M78 124 Q100 146 122 124');
const drop = (x, y, cls) => `<path class="${cls}" d="M${x} ${y} q8 12 0 17 q-8 -5 0 -17z" fill="${WHITE}"/>`;

const FACES = {
  happy: openEyes + smile,
  party: line('M70 106 Q80 92 90 106') + line('M110 106 Q120 92 130 106')
    + `<path d="M76 120 H124 Q122 148 100 148 Q78 148 76 120z" fill="${INK}"/><path d="M86 140 Q100 130 114 140 Q100 150 86 140z" fill="${WHITE}"/>`,
  focus: openEyes + line('M68 88 L90 93', 5) + line('M132 88 L110 93', 5) + line('M86 130 Q102 136 116 126'),
  sweaty: openEyes + line('M68 86 L90 92', 5) + line('M132 86 L110 92', 5)
    + `<rect x="80" y="122" width="40" height="17" rx="8" fill="${WHITE}" stroke="${INK}" stroke-width="5"/>` + line('M93 122 V139 M107 122 V139', 3)
    + drop(46, 74, 'drip') + drop(156, 84, 'drip late') + drop(170, 58, 'drip later'),
  sleepy: line('M70 106 Q80 115 90 106') + line('M110 106 Q120 115 130 106') + `<ellipse class="snore" cx="100" cy="131" rx="8" ry="7" fill="${INK}"/>`
    + `<g class="zzz" fill="${WHITE}" font-family="Anton, sans-serif"><text x="150" y="58" font-size="26">Z</text><text x="170" y="34" font-size="18">Z</text></g>`,
  sad: openEyes + line('M66 92 L88 84', 5) + line('M134 92 L112 84', 5) + line('M82 138 Q100 122 118 138') + drop(72, 118, 'drip'),
  sick: line('M70 108 H90') + line('M110 108 H130') + line('M84 132 Q92 126 100 132 T116 132')
    + line('M112 131 L142 119', 9, WHITE) + line('M112 131 L126 125.5', 4, INK)
};

/* Gear, drawn behind or in front of the body. */
const BEHIND = {
  flames: `<path class="flicker" d="M22 150 Q6 96 38 62 Q36 88 50 90 Q44 34 92 2 Q88 30 108 40 Q120 24 116 8 Q160 38 152 88 Q166 82 164 62 Q196 100 178 150 Q150 192 100 192 Q50 192 22 150z" fill="#6f8a12"/>`,
  cape: `<path class="cape" d="M56 74 Q10 130 14 188 Q58 176 100 186 Q142 176 186 188 Q190 130 144 74z" fill="${WHITE}"/><path d="M40 178 Q50 130 66 100 M160 178 Q150 130 134 100" stroke="#bdbdbd" stroke-width="4" fill="none"/>`
};
const FRONT = {
  medal: line('M62 152 Q100 176 138 152', 6, WHITE) + `<circle cx="100" cy="172" r="14" fill="${WHITE}"/><path d="M100 162 l3 7 7 .6 -5.4 4.6 1.8 7 -6.4 -3.8 -6.4 3.8 1.8 -7 -5.4 -4.6 7 -.6z" fill="${INK}"/>`,
  shades: `<path d="M62 92 H138 L134 112 Q128 122 116 120 Q106 118 104 104 H96 Q94 118 84 120 Q72 122 66 112z" fill="${INK}" stroke="${WHITE}" stroke-width="3" stroke-linejoin="round"/>` + line('M74 100 L84 110 M114 100 L124 110', 4, WHITE),
  crown: `<path d="M66 50 L60 12 L82 30 L100 4 L118 30 L140 12 L134 50 Q100 40 66 50z" fill="${WHITE}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`,
  bolts: `<g class="flicker" fill="${WHITE}"><path d="M14 40 L30 36 L24 54 L38 52 L12 84 L18 62 L6 64z M182 30 L170 28 L174 46 L162 46 L186 78 L182 56 L194 58z"/></g>`
};
let worn = [];
/* Zest looks the same on every screen, so the outfit is set once. */
export const wear = gear => { worn = gear; };

/* One arm: shoulder, elbow and fist, with a bicep whose size says how hard it is flexed. */
function arm([sx, sy], [ex, ey], [fx, fy], bicep) {
  const path = `M${sx} ${sy} L${ex} ${ey} L${fx} ${fy}`;
  const [bx, by] = [(sx + ex) / 2, (sy + ey) / 2 - (bicep > 11 ? 6 : 0)];
  const shape = (grow, color) => line(path, 15 + grow, color)
    + `<circle cx="${bx}" cy="${by}" r="${bicep + grow / 2}" fill="${color}"/><circle cx="${sx}" cy="${sy}" r="${14 + grow / 2}" fill="${color}"/><circle cx="${fx}" cy="${fy}" r="${9.5 + grow / 2}" fill="${color}"/>`;
  // A dark copy underneath separates the arm from the torso.
  return shape(6, INK) + shape(0, LIME)
    + line(`M${bx - bicep * 0.6} ${by + bicep * 0.55} Q${bx} ${by + bicep * 0.95} ${bx + bicep * 0.6} ${by + bicep * 0.55}`, 3, CUT);
}
const mirror = points => points.map(([x, y]) => [200 - x, y]);
const FLEXED = [[53, 101], [22, 104], [27, 66]], DOWN = [[53, 101], [34, 128], [42, 156]], LIMP = [[56, 104], [44, 132], [46, 162]];
const pair = (left, right, l, r) => arm(...left, l) + arm(...mirror(right), r);
const ARMS = {
  party: pair(FLEXED, FLEXED, 15, 15),
  happy: pair(DOWN, FLEXED, 11, 15),
  sad: pair(LIMP, LIMP, 10, 10),
  rest: pair(DOWN, DOWN, 11, 11)
};

/* Wide shoulders, narrow waist, chest and a six-pack. */
const TORSO = `<path d="M56 88 Q100 78 144 88 Q156 104 146 126 Q134 146 130 164 H70 Q66 146 54 126 Q44 104 56 88z" fill="${LIME}"/>
  <path d="M144 88 Q156 104 146 126 Q134 146 130 164 H116 Q134 130 134 87z" fill="${SHADE}" opacity=".6"/>`
  + line('M100 97 V160 M63 113 Q81 128 100 118 Q119 128 137 113', 3.6, CUT)
  + line('M81 132 Q90 136 100 132 Q110 136 119 132 M82 144 Q91 148 100 144 Q109 148 118 144 M83 155 Q91 159 100 155 Q109 159 117 155 M72 130 Q77 146 79 160 M128 130 Q123 146 121 160', 3, CUT);
const LEGS = line('M85 168 L80 186 M115 168 L120 186', 19, LIME) + `<path d="M69 160 H131 L133 178 H104 L100 170 L96 178 H67z" fill="${WHITE}"/>
  <path d="M60 200 q0 -15 17 -15 h13 v15z M140 200 q0 -15 -17 -15 h-13 v15z" fill="${WHITE}"/>`;

const blanket = `<path d="M34 128 Q100 156 166 128 Q178 160 170 190 Q100 200 30 190 Q22 160 34 128z" fill="${WHITE}"/>`
  + line('M34 128 Q100 156 166 128', 7, '#cfcfcf') + line('M66 143 L60 192 M100 147 V195 M134 143 L140 192 M30 166 Q100 184 170 166', 3, '#cfcfcf');

export function mascot(mood = 'happy', gear = worn) {
  const face = FACES[mood] || FACES.happy;
  const draw = (ids, from) => ids.filter(id => gear.includes(id)).map(id => from[id]).join('');
  return `<svg class="mascot ${mood}" viewBox="0 0 200 206" role="img" aria-label="Zest the lime looks ${mood}">
    <ellipse class="shadow" cx="100" cy="201" rx="56" ry="5" fill="#000" opacity=".5"/>
    ${draw(['flames', 'cape'], BEHIND)}
    <g class="legs">${LEGS}</g>
    <g class="body">
      ${TORSO}
      ${ARMS[mood] || ARMS.rest}
      <g transform="translate(0 -48)">${draw(['medal'], FRONT)}</g>
      <g transform="${HEAD}">
        <path d="M100 44 Q96 20 72 18 Q74 42 100 44z" fill="${LIME}"/><path d="M100 44 Q106 26 126 28 Q122 46 100 44z" fill="${SHADE}"/>
        <path d="M100 38 C146 38 166 70 166 108 C166 148 140 174 100 174 C60 174 34 148 34 108 C34 70 54 38 100 38z" fill="${LIME}" stroke="${INK}" stroke-width="6"/>
        <path d="M150 74 C160 116 140 156 86 172 C140 180 166 148 166 108 C166 94 160 82 150 74z" fill="${SHADE}" opacity=".6"/>
        <path d="M44 72 Q100 54 156 72 L160 86 Q100 68 40 86z" fill="${WHITE}"/>
        ${face}
        ${draw(['shades', 'crown'], FRONT)}
      </g>
      ${draw(['bolts'], FRONT)}
      ${mood === 'sick' ? `<g transform="translate(0 -62) scale(1 1.27)">${blanket}</g>` : ''}
    </g>
  </svg>`;
}

/* The weekly bosses, in greys so they never compete with Zest. 120 x 120. */
const G1 = '#8a8a8a', G2 = '#5c5c5c';
const angry = (y, gap = 17) => `<circle cx="${60 - gap}" cy="${y}" r="7" fill="${WHITE}"/><circle cx="${60 + gap}" cy="${y}" r="7" fill="${WHITE}"/>
  <circle cx="${62 - gap}" cy="${y + 1}" r="3.2" fill="${INK}"/><circle cx="${58 + gap}" cy="${y + 1}" r="3.2" fill="${INK}"/>`
  + line(`M${48 - gap} ${y - 13} L${68 - gap} ${y - 6} M${72 + gap} ${y - 13} L${52 + gap} ${y - 6}`, 5);
const teeth = (y, w = 17) => `<path d="M${60 - w} ${y} H${60 + w} V${y + 13} H${60 - w}z" fill="${INK}"/><path d="M${60 - w} ${y} l${w / 3} 7 ${w / 3} -7 ${w / 3} 7 ${w / 3} -7 ${w / 3} 7 ${w / 3} -7z" fill="${WHITE}"/>`;
const BOSS_ART = {
  snooze: `<circle cx="34" cy="22" r="13" fill="${G2}"/><circle cx="86" cy="22" r="13" fill="${G2}"/>${line('M34 100 L24 113 M86 100 L96 113', 8, G2)}<circle cx="60" cy="64" r="44" fill="${G1}"/><circle cx="60" cy="64" r="35" fill="${G2}"/>${angry(58)}${teeth(75)}`,
  couch: `<rect x="16" y="24" width="88" height="62" rx="16" fill="${G1}"/><rect x="4" y="54" width="22" height="48" rx="10" fill="${G2}"/><rect x="94" y="54" width="22" height="48" rx="10" fill="${G2}"/><rect x="22" y="80" width="76" height="24" rx="8" fill="${G2}"/>${line('M24 104 V113 M96 104 V113', 8, G2)}${angry(48)}${teeth(62)}`,
  scroll: `<rect x="24" y="5" width="72" height="110" rx="14" fill="${G2}"/><rect x="31" y="15" width="58" height="86" rx="5" fill="${G1}"/><circle cx="60" cy="108" r="3.5" fill="${WHITE}"/>${angry(46)}${teeth(66)}`,
  sugar: `<circle cx="60" cy="62" r="50" fill="${G2}"/><path d="M12 56 A48 48 0 0 1 108 56 Q104 76 92 68 Q80 90 60 86 Q40 92 30 70 Q14 78 12 56z" fill="${G1}"/>${line('M28 34 l7 5 M58 20 l8 1 M88 32 l-4 7 M42 24 l3 7', 4, WHITE)}${angry(54)}${teeth(74)}`,
  blanket: `<path d="M60 6 Q106 10 104 66 L112 112 L92 100 L76 114 L60 100 L44 114 L28 100 L8 112 L16 66 Q14 10 60 6z" fill="${G1}"/>${line('M30 92 L36 74 M90 92 L84 74', 4, G2)}${angry(48)}${teeth(66)}`,
  later: `<rect x="14" y="18" width="92" height="92" rx="12" fill="${G1}"/><path d="M14 42 V30 Q14 18 26 18 H94 Q106 18 106 30 V42z" fill="${G2}"/>${line('M38 8 V26 M82 8 V26', 7, WHITE)}${angry(66)}${teeth(84)}`
};
export const bossArt = (id, down = false) => `<svg class="boss ${down ? 'down' : ''}" viewBox="0 0 120 120" aria-hidden="true">${BOSS_ART[id]}${down ? line('M28 44 L46 62 M46 44 L28 62 M74 44 L92 62 M92 44 L74 62', 7, WHITE) : ''}</svg>`;
