// Draws one dandelion: a bright seed head with a petal for every entry that
// grows from it. Petal colour = stage, in the colour scale for the time of day.
// Sub-branches sit further out along their parent's direction. The layout is
// computed from the data, so the head fills out as entries are planted.

import { PETAL, PETAL_CORNER, HEAD } from './data.js';

const NS = 'http://www.w3.org/2000/svg';

export function svgEl(name, attrs = {}, parent) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

// Stable 0–1 pseudo-random number per string, so things look hand-placed
// but don't jump around between visits.
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// Pixel pieces from the Figma file (see PETAL in data.js), drawn once per page
// as shared <defs> and coloured by CSS: no extra image downloads.
const STEM_JOINT = 19; // the darker length of stem.svg, where it meets the head

// Add the petal shapes to the page once (inside whichever SVG draws first).
function ensureDefs(parent) {
  if (document.getElementById('dg-petal')) return;
  const svg = parent.ownerSVGElement || parent;
  const defs = svgEl('defs', {}, svg);
  svgEl('path', { id: 'dg-petal', d: PETAL.d }, defs);
  svgEl('path', { id: 'dg-petal-corner', d: PETAL_CORNER.d }, defs);
  svgEl('path', { id: 'dg-head-shape', d: HEAD.d }, defs);
  const head = svgEl('g', { id: 'dg-head' }, defs);
  svgEl('use', { href: '#dg-head-shape', class: 'head-petals' }, head);
  const c = HEAD.centre;
  svgEl('rect', { x: c.x, y: c.y, width: c.w, height: c.h, class: 'head-centre' }, head);
}

// The seed head, centred on (0,0) and scaled to the petals (k = design pixel
// size), with an outline of its shape behind it like the petals.
function headIcon(parent, k) {
  const transform = `scale(${k}) translate(${-HEAD.w / 2} ${-HEAD.h / 2})`;
  svgEl('use', { href: '#dg-head-shape', class: 'outline', transform }, parent);
  return svgEl('use', { href: '#dg-head', class: 'head', transform }, parent);
}

// One petal, centred on (x, y), in design pixels scaled by k. Edge petals point
// away from the head (rotated 90° on the left and right sides); corner petals
// use the corner piece, mirrored for the top-left and bottom-right corners.
// Behind it sits an outline of the same shape, shown on hover, focus or when
// it's the current entry.
function petal(parent, p, k, cls) {
  const corner = p.slot.corner;
  const shape = corner ? PETAL_CORNER : PETAL;
  const turn = corner ? '' : (p.slot.side === 'left' || p.slot.side === 'right' ? ' rotate(90)' : '');
  const flip = corner && (p.slot.corner === 'tl' || p.slot.corner === 'br') ? ' scale(-1 1)' : '';
  const href = corner ? '#dg-petal-corner' : '#dg-petal';
  const transform = `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})${turn}${flip} scale(${k}) translate(${-shape.w / 2} ${-shape.h / 2})`;
  svgEl('use', { href, transform, class: 'outline' }, parent);
  return svgEl('use', { href, transform, class: cls }, parent);
}

// How far round the head a dandelion fans out: about one first-ring slot (~30°)
// per tip, so a few branches sit side by side at the top, as in the mockup.
const spanFor = (leaves) => Math.min(360, leaves * 32);

/**
 * Square rings of petals around the head, as in the Figma "new pieces" frame.
 *
 * Each branch gets a slice of the circle proportional to how many tips it
 * carries (so sub-branches stay out past their branch); branches sit on ring 1,
 * sub-branches on ring 2, and so on. Each ring is a square: a corner piece at
 * each corner and regular petals spaced evenly along each side. Every entry
 * takes the free slot closest to its direction. A ring that runs out of slots
 * grows outward until everything fits.
 *
 * Sizes are in design pixels (the Figma petal is 9×14) times k = dot / 7.
 * Returns { pos: Map<id, {x, y, angle, depth, parent, slot}>, extent, k }
 * relative to the head at (0,0); extent is the radius that clears every petal.
 */
export function layoutDandelion(g, nodeId, { dot, head }) {
  const k = dot / 7;
  const pos = new Map([[nodeId, { x: 0, y: 0, angle: -90, depth: 0, parent: null }]]);
  if (!(g.children.get(nodeId) || []).length) return { pos, extent: head, k };

  const span = spanFor(g.leafCount(nodeId));
  const start = -90 - span / 2 + (span === 360 ? hash(nodeId) * 40 : 0);

  // 1. Directions: a wedge per subtree, by number of tips.
  const angles = [];
  const place = (id, a0, a1, depth) => {
    const ch = g.children.get(id) || [];
    const tot = ch.reduce((sum, c) => sum + g.leafCount(c.id), 0);
    let a = a0;
    for (const c of ch) {
      const w = ((a1 - a0) * g.leafCount(c.id)) / tot;
      const mid = a + w / 2 + (hash(c.id) - 0.5) * Math.min(6, w * 0.2);
      angles.push({ id: c.id, parent: id, angle: mid, depth: depth + 1 });
      place(c.id, a, a + w, depth + 1);
      a += w;
    }
  };
  place(nodeId, start, start + span, 0);

  // 2. Square rings. R is the distance from the head's centre to the middle of
  //    a side's petals.
  const len = PETAL.h * k;          // a petal's length, pointing outward
  const pitch = (PETAL.w + 3) * k;  // petal width + gap, along a side
  const clear = (PETAL_CORNER.w / 2 + 3 + PETAL.w / 2) * k; // keep side petals off the corner piece
  const step = len + 3 * k;         // ring to ring
  const maxDepth = Math.max(...angles.map((a) => a.depth));
  let R = head + 3 * k + len / 2;
  let extent = head;

  for (let d = 1; d <= maxDepth; d++) {
    const onRing = angles.filter((a) => a.depth === d);
    let slots = squareSlots(R, pitch, clear);
    while (slots.length < onRing.length) { R += pitch / 2; slots = squareSlots(R, pitch, clear); }

    // Each entry takes the free slot closest to its direction.
    const free = new Set(slots.keys());
    for (const a of onRing.sort((x, y) => x.angle - y.angle)) {
      let best = -1;
      let bestDist = Infinity;
      for (const i of free) {
        const diff = Math.abs((((slots[i].angle - a.angle) % 360) + 540) % 360 - 180);
        if (diff < bestDist) { bestDist = diff; best = i; }
      }
      free.delete(best);
      const sl = slots[best];
      pos.set(a.id, { x: sl.x, y: sl.y, angle: sl.angle, depth: a.depth, parent: a.parent, slot: sl });
      extent = Math.max(extent, Math.hypot(sl.x, sl.y) + len / 2 + 2 * k);
    }
    R += step;
  }
  return { pos, extent, k };
}

// The slots of one square ring: four corners plus evenly spaced petals per side.
function squareSlots(R, pitch, clear) {
  const perSide = Math.max(0, Math.floor((2 * (R - clear)) / pitch) + 1);
  const slots = [];
  const add = (x, y, side, corner) => slots.push({ x, y, side, corner, angle: (Math.atan2(y, x) * 180) / Math.PI });
  for (let i = 0; i < perSide; i++) {
    const t = (i - (perSide - 1) / 2) * pitch;
    add(t, -R, 'top');
    add(R, t, 'right');
    add(-t, R, 'bottom');
    add(-R, -t, 'left');
  }
  const c = R - 1; // tuck the corner pieces in a touch, as in the mockup
  add(c, -c, null, 'tr');
  add(c, c, null, 'br');
  add(-c, c, null, 'bl');
  add(-c, -c, null, 'tl');
  return slots;
}

/**
 * Render a dandelion head into an SVG group.
 * opts:
 *   dot, head         seed dot radius, head radius
 *   hrefFor(id)       link for each dot / the head
 *   mode              'garden' (all dots in colour) or 'viewer' (dots off the
 *                     current path are dimmed, and the path is drawn dotted)
 *   currentId         the entry being viewed
 */
export function renderDandelion(parent, g, nodeId, opts) {
  const { dot = 10, head = 16, hrefFor, mode = 'garden', currentId } = opts;
  const { pos, extent, k } = layoutDandelion(g, nodeId, { dot, head });
  ensureDefs(parent);
  const path = new Set(currentId ? g.pathTo(currentId).map((e) => e.id) : []);
  const wrap = svgEl('g', { class: `dandelion mode-${mode}` }, parent);

  const linkTo = (id, layer, cls) => {
    const entry = g.byId.get(id);
    const el = hrefFor ? svgEl('a', { href: hrefFor(id) }, layer) : svgEl('g', {}, layer);
    el.setAttribute('class', `${cls} st-${entry.status}`);
    el.dataset.id = id;
    el.dataset.title = entry.title;
    el.setAttribute('aria-label', `${entry.title} (${entry.status})`);
    return el;
  };

  if (mode === 'viewer' && path.size > 1) {
    const lines = svgEl('g', { class: 'path-lines' }, wrap);
    for (const id of path) {
      const p = pos.get(id);
      if (!p?.parent) continue;
      const from = pos.get(p.parent);
      svgEl('line', { x1: from.x, y1: from.y, x2: p.x, y2: p.y, class: 'path-line' }, lines);
    }
  }

  const seeds = svgEl('g', { class: 'seeds' }, wrap);
  // Draw outer petals first so inner (parent) petals sit on top.
  const order = [...pos.entries()].filter(([, p]) => p.parent).sort((a, b) => b[1].depth - a[1].depth);
  for (const [id, p] of order) {
    const onPath = path.has(id);
    const cls = ['seed', mode === 'viewer' && !onPath ? 'is-muted' : '', id === currentId ? 'is-current' : ''].join(' ');
    const a = linkTo(id, seeds, cls.trim());
    svgEl('circle', { cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: dot + 3, class: 'hit' }, a);
    // Colour comes from CSS: the stage (.st-*) in the current colour scale,
    // or a shadow colour for off-path petals in the viewer.
    petal(a, p, k, 'petal');
  }

  const h = linkTo(nodeId, wrap, `seed-head ${nodeId === currentId ? 'is-current' : ''}`.trim());
  svgEl('circle', { r: head * 1.13 + 4, class: 'hit' }, h); // clears the head's pixel corners
  headIcon(h, k);

  return { pos, extent, el: wrap };
}

// A straight pixel stem from the head down to the ground (stem.svg: 8 design
// pixels wide, darker for its first 19 where it meets the head).
export function renderStem(parent, length, k = 2) {
  const w = 8 * k;
  const g = svgEl('g', { class: 'stem-group' }, parent);
  svgEl('rect', { x: -w / 2, y: 0, width: w, height: length, class: 'stem' }, g);
  svgEl('rect', { x: -w / 2, y: 0, width: w, height: Math.min(length, STEM_JOINT * k), class: 'stem-joint' }, g);
  return g;
}
