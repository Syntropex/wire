// The wire and its bulbs. A real string: a row of points, each pulled by its neighbours (the wave equation).
// One loop, stopped at rest, off screen and on a hidden tab.
import { choose } from './pieces.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}, kids = []) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids); return e; };
const C = { wire: '#1238e6', ink: '#0b0b0c', red: '#d9150b', white: '#ffffff', light: '#ffc91f', dull: '#dfe2ec' };

// One bulb: its cap at the wire, the glass under it, and a tag on a string from the cap. HALF is half a tag's width.
const HALF = 75, TAG = 137, MID = 82, LONG = 205;
const GLASS = 'M-14 24C-14 44 -44 54 -44 82A44 44 0 0 0 44 82C44 54 14 44 14 24Z';
const BROKEN = 'M-14 24C-14 44 -44 54 -44 82A44 44 0 0 0 -4 126L6 107L-6 98L15 93L9 78L27 84L31 69L43 74C40 53 14 44 14 24Z';
const COIL = 'M-9 26L-13 74L-6 62L0 75L6 62L13 74L9 26', RAYS = 'M-55 88L-67 90M-52 62L-64 56M55 88L67 90M52 62L64 56M-44 113L-53 122M44 113L53 122';
const BULB = {
  lit: [C.light, GLASS, ['path', { d: COIL, stroke: C.ink, 'stroke-width': 4 }]],
  cracked: [C.red, GLASS, ['path', { d: 'M20 48L6 68L22 80L2 96L10 125M6 68L-14 74L-22 92M2 96L-12 106', stroke: C.white, 'stroke-width': 4.5 }]],
  smashed: [C.red, BROKEN, ['path', { d: 'M-6 98L-22 88L-20 72L-34 64M9 78L0 62L8 48', stroke: C.white, 'stroke-width': 4.5 }]],
  dim: [C.dull, GLASS, ['circle', { cy: 72, r: 17, fill: C.light }], ['path', { d: COIL, stroke: C.ink, 'stroke-width': 4 }]],
  off: [C.white, GLASS, ['path', { d: COIL, stroke: C.ink, 'stroke-width': 4 }]],
};
/** `hang` puts things on it (site/pieces.js) and says which cards the red ones fall on, in the same order. */
export function toy({ box, svg, chat, shakeButton, soundButton, still, told }) {
  let W, H, N, bits = [], dx, y0, sag, scale, endX, y, v, items = [], raf = 0, last = 0, acc = 0, grab = null, seen = true, shaking = 0, worker = null, queue = [], wait = 0, live = false, chatOff = 0, all = [], touched = false, cards = () => [], end = '';
  const path = el('path', { fill: 'none', stroke: C.wire, 'stroke-linecap': 'butt' }), hit = el('path', { fill: 'none', stroke: 'transparent', 'stroke-width': 90, 'pointer-events': 'stroke' }), back = el('g'), front = el('g'), shards = el('g'), crew = el('g', { visibility: 'hidden' });
  svg.append(back, hit, path, front, shards, crew);

  const base = (i) => { const t = (i * dx + 10) / (endX + 10); return y0 + sag * 4 * t * (1 - t); };
  const node = (x) => Math.max(1, Math.min(N - 2, Math.round((x + 10) / dx)));
  const lineY = (x) => { const f = Math.max(0, Math.min(N - 1.001, (x + 10) / dx)), i = Math.floor(f), a = f - i; return (Y(i)) * (1 - a) + Y(i + 1) * a; };
  const Y = (i) => { const t = i / (N - 1); return y0 + sag * 4 * t * (1 - t) + y[i]; };

  const fit = (t, room) => { const long = t.getComputedTextLength(); if (long > room) t.setAttribute('font-size', Math.max(8, t.getAttribute('font-size') * room / long).toFixed(1)); };
  /** Draws a thing as `look` says. `lit` is false for a new bulb that is still being screwed in. */
  function dress(item, look, lit = true) {
    const [fill, d, ...marks] = BULB[lit ? look.s : 'off'], dark = look.c !== 'white', ink = dark ? C.white : C.ink, tall = look.n.length * 19 + (look.t ? 30 : 12);
    item.glass = el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [el('path', { d, fill, stroke: C.ink, 'stroke-width': 5 }), ...marks.map(([n, a]) => el(n, a))]);
    item.rays = el('path', { d: RAYS, stroke: C.ink, 'stroke-width': 5, 'stroke-linecap': 'round', visibility: 'hidden' });
    item.tag = el('g', {}, [el('path', { d: `M0 18L0 ${TAG + 6}`, stroke: C.ink, 'stroke-width': 3 }), el('rect', { x: -HALF + 3, y: TAG, width: 2 * HALF - 6, height: tall, rx: 9, fill: C[look.c], stroke: dark ? C[look.c] : C.ink, 'stroke-width': 4 })]);
    item.g.replaceChildren(item.tag, item.rays, item.glass);
    [...look.n, look.t].filter(Boolean).forEach((line, i) => { const last = i === look.n.length, t = el('text', { x: 0, y: TAG + 21 + i * 19, fill: ink, 'text-anchor': 'middle', 'font-size': last ? 15.5 : 17.5, class: last ? 'small' : line.length > 12 ? 'slim' : 'mid' }); t.textContent = line; item.tag.append(t); fit(t, 2 * HALF - 20); });
    item.bad = look.c === 'red';
  }
  const cap = (item) => { item.p.replaceChildren(el('rect', { x: -16, y: -15, width: 32, height: 42, rx: 6, fill: C.ink }), el('path', { d: 'M-16 5L16 1M-16 15L16 11', stroke: C.white, 'stroke-width': 3 })); };

  function size() {
    W = box.clientWidth; H = box.clientHeight;
    const phone = W < 600, fat = phone ? 9 : 14;
    endX = W + 10;
    scale = phone ? Math.min(0.92, W / 460) : Math.max(0.78, Math.min(1.2, W / 1200, (H - 126) / LONG));
    y0 = phone ? 56 : 80; sag = phone ? 22 : 36; N = phone ? 44 : 84; dx = (endX + 10) / (N - 1);
    y = new Float32Array(N); v = new Float32Array(N);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); path.setAttribute('stroke-width', fat);
    const want = choose(all, phone ? 3 : W < 1000 ? 5 : 7), old = items;
    // Each has the room its tag needs: all of them on the screen, with even gaps.
    scale = Math.min(scale, (W - 12) / (want.length * (2 * HALF + 6)) || 1);
    back.replaceChildren(); front.replaceChildren();
    items = want.map((d, k) => {
      const was = old.find((o) => o.d === d), item = { ...d, d, g: el('g'), p: el('g'), x: W * ((k + 0.5) / want.length), a: 0, w: 0, wear: 0, state: was && was.state !== 'up' && d.c === 'red' ? 'gone' : 'up' };
      if (item.state === 'gone' && d.fix) { item.state = 'up'; was.fixed = true; }
      item.look = was?.fixed ? d.fix : d; item.fixed = was?.fixed; back.append(item.g); front.append(item.p); dress(item, item.look); cap(item); return item;
    });
    queue = []; bits = []; shards.replaceChildren(); worker = null; crew.setAttribute('visibility', 'hidden'); chat.classList.remove('on');
    draw();
  }

  function draw() {
    let d = `M-10 ${Y(0).toFixed(1)}`;
    for (let i = 1; i < N - 1; i++) d += `Q${(i * dx - 10).toFixed(1)} ${Y(i).toFixed(1)} ${((i + 0.5) * dx - 10).toFixed(1)} ${((Y(i) + Y(i + 1)) / 2).toFixed(1)}`;
    d += `L${endX + 1} ${Y(N - 1).toFixed(1)}`;
    path.setAttribute('d', d); hit.setAttribute('d', d);
    for (const it of items) {
      // The cap stays on the wire whatever happens to the bulb.
      const at = `translate(${it.x.toFixed(1)} ${lineY(it.x).toFixed(1)}) rotate(${(it.a * 57.3).toFixed(2)}) scale(${scale})`; it.p.setAttribute('transform', at);
      if (it.state === 'up') {
        it.g.setAttribute('transform', at); it.g.setAttribute('opacity', 1); it.tag.setAttribute('transform', `rotate(${(-it.a * 22).toFixed(2)} 0 18)`);
        it.glass.setAttribute('transform', it.turn > 0 ? `translate(0 ${(it.turn * 14).toFixed(1)}) scale(${(0.86 + 0.14 * Math.cos(it.turn * 26)).toFixed(3)} 1)` : '');
        it.rays.setAttribute('visibility', it.flash > 0 ? 'visible' : 'hidden');
      } else if (it.state === 'gone') it.g.setAttribute('opacity', 0);
      else { it.g.setAttribute('transform', `translate(${it.fx.toFixed(1)} ${it.fy.toFixed(1)}) rotate(${(it.r * 57.3).toFixed(1)}) scale(${scale})`); it.g.setAttribute('opacity', Math.min(1, it.left).toFixed(2)); }
    }
    for (const b of bits) { b.e.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.r.toFixed(0)}) scale(${scale})`); b.e.setAttribute('opacity', Math.min(1, b.left * 3).toFixed(2)); }
    if (worker) person();
  }

  function person() {
    const s = Math.sin(worker.step * 9), walk = worker.mode === 'walk', low = worker.mode === 'screw', a = walk ? s * 12 : 5, x = worker.x, yy = lineY(x) - 6;
    const carry = worker.job && walk;
    crew.setAttribute('visibility', 'visible'); crew.setAttribute('transform', `translate(${x.toFixed(1)} ${yy.toFixed(1)}) scale(${W < 600 ? 0.8 : 1})`);
    crew.innerHTML = `<g stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M0 -26L${a} 0M0 -26L${-a} 0" stroke="#0b0b0c" stroke-width="8"/><path d="M0 -44L0 -28" stroke="#1238e6" stroke-width="18"/><path d="M0 -47L${carry ? 15 : low ? 25 + s * 3 : 17} ${carry ? -52 : low ? -8 : -24}M0 -47L${carry ? -13 : low ? 19 - s * 3 : 9} ${carry ? -34 + s * 3 : low ? -4 : -18}" stroke="#0b0b0c" stroke-width="6"/></g><circle cy="-64" r="10" fill="#0b0b0c"/><path d="M-13 -66a13 13 0 0 1 26 0h6v4h-32z" fill="#1238e6"/>${carry ? `<path transform="translate(24 -58) rotate(${8 + s * 5}) scale(.32)" d="M-15 -8L15 -8L15 26L-15 26Z${GLASS}" fill="#ffc91f" stroke="#0b0b0c" stroke-width="9" stroke-linejoin="round"/>` : ''}`;
  }

  const say = (text, x) => { chat.textContent = text; chat.classList.add('on'); const w = chat.offsetWidth; chat.style.transform = `translate(${Math.max(10, Math.min(W - w - 10, x + (x > W * 0.6 ? -w - 26 : 30)))}px,${Math.max(-60, lineY(x) - 92 - chat.offsetHeight / 2)}px)`; };

  /** The bulb leaves its cap. It falls whole onto the card that says what to do about it, or, `now`, breaks where it is. */
  function drop(it, now = false) {
    if (it.state !== 'up' || it.turn > 0) return;
    Object.assign(it, { state: 'fall', fx: it.x, fy: lineY(it.x), vy: -120, r: it.a, whole: true, down: false });
    const card = it.bad ? cards()[all.indexOf(it.d)] : null, b = box.getBoundingClientRect(), c = card?.getBoundingClientRect();
    Object.assign(it, { card, left: 1, lie: it.x > W / 2 ? 0.35 : -0.35, to: c ? c.left - b.left + c.width / 2 : it.x, land: c ? c.top - b.top - 118 * scale : it.fy + 70 });
    if (now) smash(it);
    if (it.fix || !it.bad) queue.push(it); wait = now ? 0.7 : 1.4; v[node(it.x)] -= 500; chat.classList.remove('on');
  }
  function smash(it) {
    if (!it.whole) return; it.whole = false; it.glass.setAttribute('visibility', 'hidden'); it.tag.firstChild.setAttribute('d', `M0 ${TAG - 20}L0 ${TAG}`); crash(it.fx);
    const fill = BULB[it.look.s][0], cx = it.fx - Math.sin(it.r) * MID * scale, cy = it.fy + Math.cos(it.r) * MID * scale;
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * 6.283 + 0.4 * Math.sin(k * 7), far = (18 + 16 * Math.abs(Math.sin(k * 3))) * scale, big = 7 + 8 * Math.abs(Math.sin(k * 5 + 1)), e = el('path', { d: `M${-big} ${big * 0.6}L${big * 0.2} ${-big}L${big} ${big * 0.5}Z`, fill, stroke: C.ink, 'stroke-width': 4, 'stroke-linejoin': 'round' });
      shards.append(e); bits.push({ e, x: cx + Math.cos(a) * far, y: cy + Math.sin(a) * far, vx: Math.cos(a) * (130 + 90 * Math.abs(Math.sin(k * 2))), vy: Math.sin(a) * 170 - 150, r: k * 40, w: 300 * Math.sin(k * 4 + 1), left: 0.85 });
    }
  }
  const mark = (card) => { if (!card) return; card.classList.remove('hit'); void card.offsetWidth; card.classList.add('hit'); };

  function step(dt) {
    const c = 40000, lap = new Float32Array(N);
    for (let i = 1; i < N - 1; i++) lap[i] = y[i - 1] - 2 * y[i] + y[i + 1];
    for (let i = 1; i < N - 1; i++) { v[i] += (c * lap[i] - 9 * y[i]) * dt; v[i] *= 1 - (grab ? 14 : 1.7) * dt; }
    if (shaking > 0) { shaking -= dt; for (let k = 1; k < 5; k++) { const i = Math.round((N - 1) * k / 5); v[i] += Math.sin(shaking * 34 + k * 2) * 26000 * dt; } }
    for (let i = 1; i < N - 1; i++) y[i] = Math.max(-170, Math.min(230, y[i] + v[i] * dt));
    if (grab) { y[grab.i] += (grab.y - y[grab.i]) * Math.min(1, 40 * dt); v[grab.i] = 0; }
    for (const it of items) {
      if (it.state === 'up') {
        const i = node(it.x), slope = (y[i + 1] - y[i - 1]) / (2 * dx);
        it.w += (-58 * (it.a - slope * 0.55) + v[i] * 0.045 * (i % 2 ? 1 : -1)) * dt; it.w *= 1 - 2.6 * dt; it.a += it.w * dt; it.a = Math.max(-1.1, Math.min(1.1, it.a));
        if (it.bad) { if (Math.abs(v[i]) > 230) it.wear += Math.abs(v[i]) * dt; if (it.wear > 95) drop(it); }
      } else if (it.state === 'fall') {
        if (it.fy < it.land) { it.vy += 1900 * dt; it.fy += it.vy * dt; it.fx += (it.to - it.fx) * Math.min(1, 7 * dt); it.r += (it.lie - it.r) * Math.min(1, 7 * dt); if (it.fy >= it.land) { mark(it.card); smash(it); it.left = 1.5; } }
        else { it.left -= dt * 2.2; if (it.left <= 0) { it.left = 0; it.state = 'gone'; } }
      }
      if (it.turn > 0 && (it.turn -= dt) <= 0) { dress(it, it.look); it.flash = 0.55; v[node(it.x)] += 220; note(it.x); }
      if (it.flash > 0) it.flash -= dt;
    }
    if (bits.length) { for (const b of bits) { b.vy += 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.w * dt; b.left -= dt; if (b.left <= 0) b.e.remove(); } bits = bits.filter((b) => b.left > 0); }
  }

  function crewStep(dt) {
    if (!worker) {
      if (queue.length && !shaking && !grab && (wait -= dt) <= 0) { queue.sort((a, b) => a.x - b.x); worker = { x: -30, step: 0, mode: 'walk', job: queue.shift() }; }
      return;
    }
    worker.step += dt;
    if (worker.mode === 'walk') {
      const to = worker.job ? worker.job.x - 26 * scale : W + 50, dir = to >= worker.x ? 1 : -1; worker.x += dir * Math.min(Math.abs(to - worker.x), (worker.job ? (W < 600 ? 190 : 420) : 520) * dt);
      if (Math.abs(to - worker.x) < 1) {
        if (!worker.job) { worker = null; crew.setAttribute('visibility', 'hidden'); done(); return; }
        const it = worker.job; const same = !it.bad; it.state = 'up'; it.wear = 0; it.w = 0; if (!same) { it.fixed = true; it.look = it.fix; }
        // A bulb that had nothing wrong with it is put back as it was, and the lineworker says so.
        it.turn = 0.75; dress(it, it.look, false); say(same ? 'Nothing was listed against that one. Same again.' : it.say, it.x); worker.mode = 'screw'; worker.left = it.turn;
      }
    } else if ((worker.left -= dt) <= 0 && worker.mode === 'screw') { worker.mode = 'talk'; worker.left = 2;
    } else if (worker.left <= 0) { chat.classList.remove('on'); queue.sort((a, b) => a.x - b.x); worker.job = queue.shift() ?? null; worker.mode = 'walk'; }
  }
  const SWAP = 'Swap the bad ones';
  const hanging = () => items.some((i) => i.bad && i.state === 'up');
  function done() { shakeButton.textContent = hanging() ? SWAP : 'Start again'; if (!hanging() && items.some((i) => i.d.c === 'red')) told(end); }

  function loop(now) {
    raf = 0; const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; acc += dt;
    while (acc > 1 / 240) { step(1 / 240); acc -= 1 / 240; }
    if (shaking < 0) shaking = 0;
    crewStep(dt); draw();
    let e = 0; for (let i = 0; i < N; i++) e += Math.abs(v[i]) + Math.abs(y[i]) * 4; for (const it of items) e += it.state === 'fall' ? 1e4 : it.state === 'up' ? (Math.abs(it.w) + Math.abs(it.a)) * 60 + (it.turn > 0 || it.flash > 0 ? 1e4 : 0) : 0; e += bits.length * 1e3;
    if (e < 110 && !grab && !worker && !queue.length && !shaking) { if (items.some((i) => i.state === 'gone')) done(); y.fill(0); v.fill(0); items.forEach((i) => { i.w = 0; }); live = false; draw(); return; }
    wake();
  }
  function wake() { live = true; if (!raf && seen && !document.hidden) { raf = requestAnimationFrame(loop); } }
  const start = () => { if (!live) { last = performance.now(); acc = 0; } wake(); };

  /* sound: made only after a press, soft, and off with the button */
  let ctx = null, on = true, heard = 0;
  const TUNE = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
  const unlock = () => { if (!ctx && on) try { ctx = new AudioContext(); } catch { on = false; } ctx?.resume?.(); };
  function note(x, loud = 1) {
    if (!ctx || !on || ctx.currentTime - heard < 0.05) return; heard = ctx.currentTime;
    const f = TUNE[Math.max(0, Math.min(9, Math.floor((x / W) * 10)))], t = ctx.currentTime, g = ctx.createGain(), low = ctx.createBiquadFilter();
    low.type = 'lowpass'; low.frequency.setValueAtTime(f * 7, t); low.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.7);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13 * loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0006, t + 1.3); low.connect(g).connect(ctx.destination);
    for (const [k, type] of [[1, 'triangle'], [1.004, 'sawtooth']]) { const o = ctx.createOscillator(), m = ctx.createGain(); m.gain.value = type === 'sawtooth' ? 0.22 : 0.9; o.type = type; o.frequency.value = f * k; o.connect(m).connect(low); o.start(t); o.stop(t + 1.35); }
  }
  /** Glass: a short, soft hiss with a few high notes in it. */
  function crash(x) {
    if (!ctx || !on) return; const t = ctx.currentTime, n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate), d = b.getChannelData(0), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; n.buffer = b; hp.type = 'highpass'; hp.frequency.value = 3200; g.gain.value = 0.12; n.connect(hp).connect(g).connect(ctx.destination); n.start(t);
    [2100, 2790, 3650].forEach((f, k) => { const o = ctx.createOscillator(), m = ctx.createGain(), at = t + 0.02 + k * 0.045; o.frequency.value = f + x * 0.4; m.gain.setValueAtTime(0, at); m.gain.linearRampToValueAtTime(0.03, at + 0.004); m.gain.exponentialRampToValueAtTime(0.0005, at + 0.35); o.connect(m).connect(ctx.destination); o.start(at); o.stop(at + 0.4); });
  }
  soundButton.addEventListener('click', () => { on = !on; soundButton.textContent = on ? 'Sound on' : 'Sound off'; soundButton.setAttribute('aria-pressed', on); if (on) { unlock(); note(W / 2); } });

  const swapAll = (fixed) => { for (const it of items) if (it.d.c === 'red') { if (fixed && !it.fix) { it.state = 'gone'; continue; } it.state = 'up'; it.fixed = fixed; it.look = fixed ? it.fix : it.d; it.wear = 0; it.turn = 0; dress(it, it.look); it.a = still ? 0 : 0.5; } queue = []; };
  shakeButton.addEventListener('click', () => {
    unlock(); touched = true;
    if (worker || queue.length) { shaking = still ? 0 : 0.5; note(W * 0.4); start(); return; }
    if (!hanging()) { swapAll(false); done(); note(W * 0.7); if (still) draw(); else { v[Math.round(N / 2)] = 900; start(); } return; }
    if (still) { swapAll(true); draw(); done(); return; }
    shake();
  });
  function shake() {
    shaking = 0.95; [0.2, 0.45, 0.72].forEach((p, k) => setTimeout(() => note(W * p), k * 110));
    items.filter((i) => i.bad).forEach((it, k) => setTimeout(() => { if (items.includes(it)) drop(it); }, 420 + k * 170)); start();
  }

  if (!still) {
    const at = (e) => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    let was = null;
    svg.addEventListener('pointerdown', (e) => {
      const p = at(e); if (p.x > endX || p.y < lineY(p.x) - 70 || p.y > lineY(p.x) + LONG * scale) return;
      unlock(); touched = true; const i = node(p.x); grab = { i, off: p.y - y[i], y: y[i], id: e.pointerId, top: 0 }; if (e.pointerType === 'mouse') { grab.off = Math.min(grab.off, p.y); svg.style.cursor = 'grabbing'; }
      try { svg.setPointerCapture(e.pointerId); } catch { /* gone */ } was = p; start();
    });
    svg.addEventListener('pointermove', (e) => {
      const p = at(e);
      if (grab?.id === e.pointerId) {
        grab.y = Math.max(-120, Math.min(170, p.y - grab.off)); grab.top = Math.max(grab.top, Math.abs(grab.y)); const near = items.find((it) => it.state === 'up' && Math.abs(it.x - p.x) < 80); if (near) near.w += (p.x - was.x) * 0.03;
        const i = node(p.x); if (Math.abs(i - grab.i) > 1) { grab.i = i; grab.top += 5; if (e.pointerType !== 'mouse') { v[i] += (p.x - was.x) * 60; note(p.x, 0.5); } }
      } else if (was && e.pointerType === 'mouse' && p.x < endX) {
        const a = was.y - lineY(was.x), b = p.y - lineY(p.x); if (a * b < 0) { v[node(p.x)] += Math.max(-900, Math.min(900, (p.y - was.y) * 45)); note(p.x, 0.6); start(); }
      }
      was = p;
    });
    const let_go = (e) => {
      if (grab?.id !== e.pointerId) return; const { i, top } = grab, x = i * dx; grab = null; svg.style.cursor = '';
      if (top < 8) {
        v[i] += 950;
        // A tap on a bulb breaks it. A tap on its tag says what the thing is, and points to its card.
        const it = items.find((o) => o.state === 'up' && Math.abs(o.x - was.x) < HALF * scale), at = it ? (was.y - lineY(was.x)) / scale : 0;
        if (it && at > 20 && at < TAG - 4) drop(it, true);
        else if (it && at >= TAG - 4 && !worker && !queue.length) { say(it.fixed ? `${it.fix.n.join(' ')}: ${it.fix.t.toLowerCase()}.` : it.say, it.x); clearTimeout(chatOff); chatOff = setTimeout(() => { if (!worker) chat.classList.remove('on'); }, 4200); if (it.bad) mark(cards()[all.indexOf(it.d)]); }
      }
      note(x, Math.min(1, 0.5 + top / 120));
      if (top > 45) for (const it of items) if (it.bad && it.state === 'up' && Math.abs(it.x - x) < 150) drop(it);
      wait = Math.max(wait, 1.2); start();
    };
    for (const n of ['pointerup', 'pointercancel']) svg.addEventListener(n, let_go);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && live) { last = performance.now(); wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; } }).observe(box);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && live) { last = performance.now(); wake(); } });
  }
  const hello = () => { if (!still && !live) { v[Math.round(N * 0.3)] = 1100; start(); } };
  // Once, for someone who has not touched it.
  if (!still) setTimeout(() => { const it = items.find((i) => i.bad); if (touched || !seen || worker || !it || document.hidden) return; touched = true; say('Go on, break a bulb. We will swap it.', it.x); chatOff = setTimeout(() => { if (!worker) chat.classList.remove('on'); }, 4500); }, 5500);
  /** Hangs up something else. `shaken` shakes it once it is up; `words` are read out when the bad ones are gone. */
  function hang(next, { on, words, shaken = false }) {
    touched ||= shaken; all = next; cards = on; end = words; items = []; shaking = 0; grab = null; size(); chat.classList.remove('on');
    shakeButton.hidden = !all.some((i) => i.c === 'red'); shakeButton.textContent = SWAP;
    if (still) return;
    items.forEach((it, k) => { it.a = k % 2 ? 0.5 : -0.5; }); v[Math.round(N / 2)] = 700; start();
    if (shaken && hanging()) { const mine = items; setTimeout(() => { if (items === mine && !grab) shake(); }, 1100); }
  }
  return { size, hello, hang };
}
