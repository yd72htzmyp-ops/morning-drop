/* Zest, the mascot: a round lime with a headband and trainers, drawn from scratch.
   mascot(mood) returns an SVG string; css/styles.css animates its parts.
   Moods: happy, party, focus, sweaty, sleepy, sad, sick. */
const INK = '#0d0d0d', LIME = '#d4ff3a', SHADE = '#a9d11f', WHITE = '#fff';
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

const ARMS = {
  party: 'M42 100 Q20 82 22 54 M158 100 Q180 82 178 54',
  happy: 'M40 118 Q18 124 20 142 M160 112 Q182 104 180 80',
  sad: 'M42 122 Q28 140 32 160 M158 122 Q172 140 168 160',
  rest: 'M40 118 Q20 128 26 146 M160 118 Q180 128 174 146'
};

const blanket = `<path d="M34 128 Q100 156 166 128 Q178 160 170 190 Q100 200 30 190 Q22 160 34 128z" fill="${WHITE}"/>`
  + line('M34 128 Q100 156 166 128', 7, '#cfcfcf') + line('M66 143 L60 192 M100 147 V195 M134 143 L140 192 M30 166 Q100 184 170 166', 3, '#cfcfcf');

export function mascot(mood = 'happy') {
  const face = FACES[mood] || FACES.happy;
  return `<svg class="mascot ${mood}" viewBox="0 0 200 206" role="img" aria-label="Zest the lime looks ${mood}">
    <ellipse class="shadow" cx="100" cy="199" rx="52" ry="6" fill="#000" opacity=".5"/>
    <g class="legs">${line('M80 168 V188 M120 168 V188', 8, SHADE)}
      <path d="M62 196 q0 -14 16 -14 h10 v14z M138 196 q0 -14 -16 -14 h-10 v14z" fill="${WHITE}"/></g>
    <g class="body">
      ${line(ARMS[mood] || ARMS.rest, 9, SHADE)}
      <path d="M100 44 Q96 20 72 18 Q74 42 100 44z" fill="${LIME}"/><path d="M100 44 Q106 26 126 28 Q122 46 100 44z" fill="${SHADE}"/>
      <path d="M100 38 C146 38 166 70 166 108 C166 148 140 174 100 174 C60 174 34 148 34 108 C34 70 54 38 100 38z" fill="${LIME}"/>
      <path d="M150 74 C160 116 140 156 86 172 C140 180 166 148 166 108 C166 94 160 82 150 74z" fill="${SHADE}" opacity=".6"/>
      <path d="M44 72 Q100 54 156 72 L160 86 Q100 68 40 86z" fill="${WHITE}"/>
      ${face}
      ${mood === 'sick' ? blanket : ''}
    </g>
  </svg>`;
}
