// The Syntropex kit: the cut-paper art of the "Graphite" look, for every Syntropex site.
//
// Flat shapes on the graphite stage, on a 60px grid, in paper white, red and yellow, with mid
// graphite for the quiet pieces. Orange is never an art colour: it appears only as an agent's
// visor, which may perch on a piece.
//
// This one module draws every picture, wherever it is needed: as an SVG file (compose, in Node, for
// brand/scripts/art.mjs and the link previews), as a live <svg> in a page (element, in the browser),
// and piece by piece for the living art (live/engine.js). It needs no DOM to make a file.
//
// A composition is a list of pieces in grid units, so one can be redrawn by editing its list:
//   ['bar', x, y, w, h, fill]            a bar or a stem
//   ['q', cx, cy, r, quad, fill]         a quarter-disc: its square corner, radius, 'tl' 'tr' 'bl' 'br'
//   ['half', cx, cy, r, dir, fill]       a half-disc: the middle of its flat side, the way it bulges
//   ['dot', cx, cy, r, fill]             a disc
//   ['ring', cx, cy, r, t, fill]         a disc with a hole: outer radius, thickness
//   ['arc', cx, cy, r, t, a0, a1, fill]  part of a ring, between two angles (0 is east, clockwise)
//   ['drop', x, y, w, h, fill]           a triangle pointing down (the Thoughtropy mark's drop)
//   ['tri', x, y, w, h, fill]            a triangle pointing up (the Autropy mark's apex)
//   ['chev', cx, y, w, h, t, dir, fill]  a chevron: its tip, width, height, leg thickness, 'up' 'right' 'down' 'left'
//   ['comma', cx, cy, r, turn, side, fill]  half of the syntropex mark: centre, radius, degrees turned, 'a' or 'b'
//   ['visor', x, y, size]                an agent: the orange tile with two eyes
//
// Each brand's own pieces come from its mark: Thoughtropy the bar, the stem and the drop; Autropy the
// chevron and its apex; the lab the two commas. A mark itself is never redrawn from them.

export const U = 60;
export const PAPER = '#F2F1EC', RED = '#D7261C', YELLOW = '#FFC61A', SHADE = '#2A2E36';
export const VISOR = '#FF5500', VISOR_FACE = '#1A0D06', VISOR_EYE = '#FFE9D6';

const n = (value) => +(value * U).toFixed(2);
const QUAD = { tl: [-1, -1], tr: [1, -1], bl: [-1, 1], br: [1, 1] };
const TURN = { up: 0, right: 90, down: 180, left: 270 };
const polar = (cx, cy, r, degrees) => [cx + r * Math.cos((degrees * Math.PI) / 180), cy + r * Math.sin((degrees * Math.PI) / 180)];
const path = (d, fill) => ['path', { d, fill }];

// Each piece as a list of plain nodes, [tag, attributes], so the same description becomes text in a
// file or elements in a page.
const draw = {
  bar: (x, y, w, h, fill) => [['rect', { x: n(x), y: n(y), width: n(w), height: n(h), fill }]],
  q: (cx, cy, r, quad, fill) => {
    const [dx, dy] = QUAD[quad];
    return [path(`M${n(cx)} ${n(cy)}H${n(cx + dx * r)}A${n(r)} ${n(r)} 0 0 ${dx * dy > 0 ? 1 : 0} ${n(cx)} ${n(cy + dy * r)}Z`, fill)];
  },
  half: (cx, cy, r, dir, fill) => [path({
    up: `M${n(cx - r)} ${n(cy)}A${n(r)} ${n(r)} 0 0 1 ${n(cx + r)} ${n(cy)}Z`,
    down: `M${n(cx - r)} ${n(cy)}A${n(r)} ${n(r)} 0 0 0 ${n(cx + r)} ${n(cy)}Z`,
    left: `M${n(cx)} ${n(cy - r)}A${n(r)} ${n(r)} 0 0 0 ${n(cx)} ${n(cy + r)}Z`,
    right: `M${n(cx)} ${n(cy - r)}A${n(r)} ${n(r)} 0 0 1 ${n(cx)} ${n(cy + r)}Z`,
  }[dir], fill)],
  dot: (cx, cy, r, fill) => [['circle', { cx: n(cx), cy: n(cy), r: n(r), fill }]],
  ring: (cx, cy, r, t, fill) => {
    const circle = (radius) => `M${n(cx - radius)} ${n(cy)}A${n(radius)} ${n(radius)} 0 1 0 ${n(cx + radius)} ${n(cy)}A${n(radius)} ${n(radius)} 0 1 0 ${n(cx - radius)} ${n(cy)}Z`;
    return [['path', { 'fill-rule': 'evenodd', d: `${circle(r)}${circle(r - t)}`, fill }]];
  },
  arc: (cx, cy, r, t, a0, a1, fill) => {
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    const [x0, y0] = polar(cx, cy, r, a0), [x1, y1] = polar(cx, cy, r, a1);
    const [x2, y2] = polar(cx, cy, r - t, a1), [x3, y3] = polar(cx, cy, r - t, a0);
    return [path(`M${n(x0)} ${n(y0)}A${n(r)} ${n(r)} 0 ${large} 1 ${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}A${n(r - t)} ${n(r - t)} 0 ${large} 0 ${n(x3)} ${n(y3)}Z`, fill)];
  },
  drop: (x, y, w, h, fill) => [path(`M${n(x)} ${n(y)}H${n(x + w)}L${n(x + w / 2)} ${n(y + h)}Z`, fill)],
  tri: (x, y, w, h, fill) => [path(`M${n(x)} ${n(y + h)}H${n(x + w)}L${n(x + w / 2)} ${n(y)}Z`, fill)],
  // Drawn pointing up from its tip, as in the mark, then turned about the tip.
  chev: (cx, y, w, h, t, dir, fill) => {
    const half = w / 2, inner = y + (h * t) / half;
    const d = `M${n(cx)} ${n(y)}L${n(cx + half)} ${n(y + h)}H${n(cx + half - t)}L${n(cx)} ${n(inner)}L${n(cx - half + t)} ${n(y + h)}H${n(cx - half)}Z`;
    const turn = TURN[dir];
    return [turn ? ['path', { d, fill, transform: `rotate(${turn} ${n(cx)} ${n(y)})` }] : path(d, fill)];
  },
  // The mark is two of these, 'a' and 'b', turned 15 degrees.
  comma: (cx, cy, r, turn, side, fill) => {
    const sweep = side === 'a' ? 0 : 1;
    const d = `M${n(cx)} ${n(cy - r)}A${n(r)} ${n(r)} 0 0 ${sweep} ${n(cx)} ${n(cy + r)}A${n(r / 2)} ${n(r / 2)} 0 0 0 ${n(cx)} ${n(cy)}A${n(r / 2)} ${n(r / 2)} 0 0 1 ${n(cx)} ${n(cy - r)}Z`;
    return [turn ? ['path', { d, fill, transform: `rotate(${turn} ${n(cx)} ${n(cy)})` }] : path(d, fill)];
  },
  visor: (x, y, size) => {
    const s = size * U, px = x * U, py = y * U, r = (value) => +value.toFixed(2);
    return [
      ['rect', { x: r(px), y: r(py), width: r(s), height: r(s), rx: r(s * 0.3), fill: VISOR }],
      ['rect', { x: r(px + s * 0.14), y: r(py + s * 0.28), width: r(s * 0.72), height: r(s * 0.44), rx: r(s * 0.22), fill: VISOR_FACE }],
      ['rect', { x: r(px + s * 0.335), y: r(py + s * 0.37), width: r(s * 0.1), height: r(s * 0.26), rx: r(s * 0.05), fill: VISOR_EYE }],
      ['rect', { x: r(px + s * 0.565), y: r(py + s * 0.37), width: r(s * 0.1), height: r(s * 0.26), rx: r(s * 0.05), fill: VISOR_EYE }],
    ];
  },
};

/** The kinds of piece there are. */
export const KINDS = Object.keys(draw);

/** One piece as plain nodes: a list of [tag, attributes]. */
export function nodes([kind, ...args]) {
  if (!draw[kind]) throw new Error(`No piece called "${kind}"`);
  return draw[kind](...args);
}

const text = (list) => list.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([key, value]) => `${key}="${value}"`).join(' ')}/>`).join('');

// Which way a piece slides in from when the picture opens: stems rise, hanging things fall, the
// rest come from the side they lean to.
const FROM = {
  bar: [0, 18], drop: [0, -22], tri: [0, 20], dot: [0, -14], ring: [0, -14], half: [0, 16], q: [14, 12],
  arc: [-12, 10], chev: [0, 22], comma: [-16, 0], visor: [0, -26],
};

/**
 * One composition as a whole SVG file. `w` and `h` are in grid units. `settle` makes the pieces
 * slide into place once when the picture loads; the styles for that travel inside the file, so it
 * works as an <img>, and stop for reduced motion. `ground` paints the stage behind the pieces, for
 * a picture that must stand on its own (a link preview); pages leave it out and show their own.
 */
export function compose(pieces, { w, h, settle = false, ground = '' }) {
  const body = pieces.map((piece, index) => {
    const shape = text(nodes(piece));
    if (!settle) return `  ${shape}`;
    const [dx, dy] = FROM[piece[0]];
    return `  <g class="p" style="--i:${index};--dx:${dx}px;--dy:${dy}px">${shape}</g>`;
  }).join('\n');
  const style = settle ? `
  <style>
    .p { animation: settle 620ms cubic-bezier(0.2, 0.8, 0.2, 1) both; animation-delay: calc(120ms + var(--i) * 34ms); }
    @keyframes settle { from { opacity: 0; transform: translate(var(--dx), var(--dy)); } }
    @media (prefers-reduced-motion: reduce) { .p { animation: none; } }
  </style>` : '';
  const back = ground ? `\n  <rect width="${w * U}" height="${h * U}" fill="${ground}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * U}" height="${h * U}" viewBox="0 0 ${w * U} ${h * U}">${style}${back}
${body}
</svg>
`;
}

// --- In a page ----------------------------------------------------------------------------------------

const NS = 'http://www.w3.org/2000/svg';
/** An SVG element with its attributes (browser only). */
export function el(name, attrs = {}) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
/** One piece as elements, ready to append (browser only). `fill` overrides the piece's own colour. */
export const shape = (piece, fill = null) => nodes(piece).map(([tag, attrs]) => el(tag, fill ? { ...attrs, fill } : attrs));

/**
 * A composition as a live <svg> that fills its box (browser only), hidden from screen readers, with
 * one <g class="piece piece-KIND"> for each piece. `settle` makes the pieces slide into place once
 * (the `.art-settle` rules: the page's stylesheet, or live/live.css; off for reduced motion).
 * `slice` crops the picture to fill the box instead of fitting inside it; `align` says which part
 * stays in view.
 */
export function element(pieces, { w, h, className = '', settle = false, slice = false, align = 'xMidYMid' } = {}) {
  const svg = el('svg', {
    class: `art ${className}${settle ? ' art-settle' : ''}`.trim(),
    viewBox: `0 0 ${w * U} ${h * U}`,
    preserveAspectRatio: `${align} ${slice ? 'slice' : 'meet'}`,
    'aria-hidden': 'true', focusable: 'false',
  });
  pieces.forEach((piece, index) => {
    const g = el('g', { class: `piece piece-${piece[0]}` });
    g.append(...shape(piece));
    if (settle) {
      const [dx, dy] = FROM[piece[0]];
      g.style.setProperty('--i', index);
      g.style.setProperty('--dx', `${dx}px`);
      g.style.setProperty('--dy', `${dy}px`);
    }
    svg.append(g);
  });
  // Once the last piece has settled the art is still for good: a resize must not replay it.
  if (settle && svg.lastElementChild) svg.lastElementChild.addEventListener('animationend', () => svg.classList.remove('art-settle'), { once: true });
  return svg;
}

// --- Helpers for writing compositions -------------------------------------------------------------------

// Stems are a third of a cell thick and centred on grid lines, as in Thoughtropy's tree.
export const T = 1 / 3, C = T / 2;
export const stem = (x, y, len, fill = PAPER) => ['bar', x - C, y, T, len, fill];   // rises from y for len, centred on x
export const limb = (x, y, len, fill = PAPER) => ['bar', x, y - C, len, T, fill];   // runs right from x for len, centred on y

/**
 * A scene for the living art (live/engine.js) as the flat list of pieces that draws it standing
 * still: what lies behind, each part in order, then an agent's visor on each perch (leave them out
 * with `agents: false`, for a picture that is shown without its crew). One list serves both, so the
 * still picture and the living one can never drift apart.
 *
 * A scene is { w, h, align, fit, floor, back: [pieces], parts: [...], agents: [...], hint }. The living
 * picture is cropped to fill its box, keeping `align` in view, unless `fit` is 'meet': then it is
 * shown whole inside the box, standing where `align` says.
 *   parts    { id, piece, name, on, wood, breaks, anchored }. `on` is the part that holds this one up:
 *            when that one falls this one goes with it, and it can only be put back once that one is
 *            home. `wood` marks stems and limbs, which only a strong sweep brings down. `breaks` marks
 *            what a hard hit splits in two (a half-disc, a dot, a ring). `anchored` never falls: there
 *            is always something to rebuild on. `name` is what the crew calls the part.
 *   agents   { at: [x, y, size], name, on }: where each one perches, and the part it sits on.
 *   floor    a height in cells that fallen parts land on, when the picture has its own ground; left
 *            out, they land on the ledge the page gives, or at the foot of the box.
 *   hint     the id of a part that stirs once by itself, so a visitor finds out the picture moves.
 */
export const still = (scene, { agents = true } = {}) => [
  ...(scene.back || []),
  ...scene.parts.map((part) => part.piece),
  ...(agents ? (scene.agents || []).map(({ at }) => ['visor', ...at]) : []),
];
