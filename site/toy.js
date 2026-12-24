// The washing line. A real string: a row of points, each pulled by its neighbours (the wave equation).
// One loop, stopped at rest, off screen and on a hidden tab.
import { choose } from './pieces.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}, kids = []) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...kids); return e; };
const ROOM = { shirt: 102, towel: 104, sock: 66 };
const C = { wire: '#1238e6', ink: '#0b0b0c', red: '#d9150b', white: '#ffffff' };

const SHAPE = {
  shirt: { d: 'M-46 0L-24 0Q0 24 24 0L46 0L88 36L68 68L56 59L56 152L-56 152L-56 59L-68 68L-88 36Z', pegs: [-37, 37], at: [0, 66], w: 88 },
  towel: { d: 'M-58 0L58 0L58 168L-58 168Z', pegs: [-44, 44], at: [0, 62], w: 58, stripes: true },
  sock: { d: 'M-37 0L37 0L37 92Q38 104 52 110L78 122Q96 132 90 152Q86 168 66 168L0 168Q-37 168 -37 130Z', pegs: [-22, 22], at: [0, 40], w: 37, foot: [26, 148] },
};
/** `hang` puts things on it (site/pieces.js) and says which cards the red ones fall on, in the same order. */
export function toy({ box, svg, chat, shakeButton, soundButton, still, told }) {
  let W, H, N, dx, y0, sag, scale, endX, y, v, items = [], raf = 0, last = 0, acc = 0, grab = null, seen = true, shaking = 0, worker = null, queue = [], wait = 0, live = false, chatOff = 0, all = [], cards = () => [], end = '';
  const path = el('path', { fill: 'none', stroke: C.wire, 'stroke-linecap': 'butt' }), hit = el('path', { fill: 'none', stroke: 'transparent', 'stroke-width': 90, 'pointer-events': 'stroke' }), back = el('g'), front = el('g'), crew = el('g', { visibility: 'hidden' });
  svg.append(back, hit, path, front, crew);

  const base = (i) => { const t = (i * dx + 10) / (endX + 10); return y0 + sag * 4 * t * (1 - t); };
  const node = (x) => Math.max(1, Math.min(N - 2, Math.round((x + 10) / dx)));
  const lineY = (x) => { const f = Math.max(0, Math.min(N - 1.001, (x + 10) / dx)), i = Math.floor(f), a = f - i; return (Y(i)) * (1 - a) + Y(i + 1) * a; };
  const Y = (i) => { const t = i / (N - 1); return y0 + sag * 4 * t * (1 - t) + y[i]; };

  const fit = (t, room) => { const long = t.getComputedTextLength(); if (long > room) t.setAttribute('font-size', Math.max(8, t.getAttribute('font-size') * room / long).toFixed(1)); };
  function dress(item, look) {
    const s = SHAPE[item.s], ink = look.c === 'white' ? C.ink : C.white, small = [look.t].flat();
    item.g.replaceChildren(el('path', { d: s.d, fill: C[look.c], stroke: look.c === 'white' ? C.ink : C[look.c], 'stroke-width': 5, 'stroke-linejoin': 'round' }));
    if (s.stripes && look.n.length < 3) item.g.append(el('path', { d: 'M-58 146L58 146M-58 156L58 156', stroke: ink, 'stroke-width': 4 }));
    if (item.s === 'sock') item.g.append(el('path', { d: 'M-34 14L34 14', stroke: ink, 'stroke-width': 4 }));
    look.n.forEach((line, i) => { const t = el('text', { x: s.at[0], y: s.at[1] + i * 19, fill: ink, 'text-anchor': 'middle', 'font-size': item.s === 'shirt' ? 17 : 16.5, class: line.length > 10 ? 'slim' : 'mid' }); t.textContent = line; item.g.append(t); fit(t, ROOM[item.s]); });
    (look.n.length > 2 && !s.foot ? [small.join(' ')] : small).forEach((line, i) => { const [x, yy] = s.foot ?? [0, s.at[1] + Math.max(48, look.n.length * 19 + 8)]; const t = el('text', { x, y: yy + i * 16, fill: ink, 'text-anchor': 'middle', 'font-size': 13.5, class: 'small' }); t.textContent = line; item.g.append(t); fit(t, s.foot ? 96 : ROOM[item.s]); });
    item.bad = look.c === 'red';
  }
  const pegs = (item) => { item.p.replaceChildren(...SHAPE[item.s].pegs.map((x) => el('rect', { x: x - 6, y: -19, width: 12, height: 40, rx: 3, fill: item.look.c === 'ink' ? '#8b93a8' : C.ink }))); };

  function size() {
    W = box.clientWidth; H = box.clientHeight;
    const phone = W < 600, fat = phone ? 9 : 14;
    endX = W + 10;
    scale = phone ? Math.min(0.92, W / 460) : Math.max(0.78, Math.min(1.2, W / 1200, (H - 165) / 205));
    y0 = phone ? 56 : 80; sag = phone ? 22 : 36; N = phone ? 44 : 84; dx = (endX + 10) / (N - 1);
    y = new Float32Array(N); v = new Float32Array(N);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); path.setAttribute('stroke-width', fat);
    const want = choose(all, phone ? 3 : W < 1000 ? 5 : 7), old = items;
    // A phone has little room, so there each thing gets the width it needs: all of it on the screen, with even gaps.
    const across = (d) => (d.s === 'sock' ? [40, 94] : [SHAPE[d.s].w + 3, SHAPE[d.s].w + 3]), sum = want.reduce((n, d) => n + across(d)[0] + across(d)[1], 0);
    if (phone && sum) scale = Math.max(W / 520, Math.min(scale, (W - 24) / sum));
    let edge = 0; const gap = (W - 12 - sum * scale) / Math.max(1, want.length - 1), spot = want.map((d) => { const x = 6 + edge + across(d)[0] * scale; edge += (across(d)[0] + across(d)[1]) * scale + gap; return x; });
    back.replaceChildren(); front.replaceChildren();
    items = want.map((d, k) => {
      const was = old.find((o) => o.d === d), item = { ...d, d, g: el('g'), p: el('g'), x: phone && want.length > 1 ? spot[k] : endX * ((k + 0.5) / want.length) - (d.s === 'sock' ? 34 * scale : 0), a: 0, w: 0, wear: 0, state: was && was.state !== 'up' ? 'gone' : 'up' };
      if (item.state === 'gone' && d.fix) { item.state = 'up'; was.fixed = true; }
      item.look = was?.fixed ? d.fix : d; item.fixed = was?.fixed; back.append(item.g); front.append(item.p); dress(item, item.look); pegs(item); return item;
    });
    queue = []; worker = null; crew.setAttribute('visibility', 'hidden'); chat.classList.remove('on');
    draw();
  }

  function draw() {
    let d = `M-10 ${Y(0).toFixed(1)}`;
    for (let i = 1; i < N - 1; i++) d += `Q${(i * dx - 10).toFixed(1)} ${Y(i).toFixed(1)} ${((i + 0.5) * dx - 10).toFixed(1)} ${((Y(i) + Y(i + 1)) / 2).toFixed(1)}`;
    d += `L${endX + 1} ${Y(N - 1).toFixed(1)}`;
    path.setAttribute('d', d); hit.setAttribute('d', d);
    for (const it of items) {
      if (it.state === 'up') { const at = `translate(${it.x.toFixed(1)} ${lineY(it.x).toFixed(1)}) rotate(${(it.a * 57.3).toFixed(2)}) scale(${scale})`; it.g.setAttribute('transform', at); it.p.setAttribute('transform', at); it.p.setAttribute('visibility', 'visible'); it.g.setAttribute('opacity', 1); }
      else if (it.state === 'gone') { it.g.setAttribute('opacity', 0); it.p.setAttribute('visibility', 'hidden'); }
      else { it.g.setAttribute('transform', `translate(${it.fx.toFixed(1)} ${it.fy.toFixed(1)}) rotate(${(it.r * 57.3).toFixed(1)}) scale(${(scale * it.left).toFixed(3)})`); it.g.setAttribute('opacity', it.left.toFixed(2)); it.p.setAttribute('visibility', 'hidden'); }
    }
    if (worker) person();
  }

  function person() {
    const s = Math.sin(worker.step * 9), walk = worker.mode === 'walk', a = walk ? s * 12 : 5, x = worker.x, yy = lineY(x) - 6;
    const carry = worker.job && walk;
    crew.setAttribute('visibility', 'visible'); crew.setAttribute('transform', `translate(${x.toFixed(1)} ${yy.toFixed(1)}) scale(${W < 600 ? 0.8 : 1})`);
    crew.innerHTML = `<g stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M0 -26L${a} 0M0 -26L${-a} 0" stroke="#0b0b0c" stroke-width="8"/><path d="M0 -44L0 -28" stroke="#1238e6" stroke-width="18"/><path d="M0 -47L${carry ? 15 : 17} ${carry ? -52 : -24}M0 -47L${carry ? -13 : 9} ${carry ? -34 + s * 3 : -18}" stroke="#0b0b0c" stroke-width="6"/></g><circle cy="-64" r="10" fill="#0b0b0c"/><path d="M-13 -66a13 13 0 0 1 26 0h6v4h-32z" fill="#1238e6"/>${carry ? `<path transform="translate(24 -58) rotate(${8 + s * 5}) scale(.26)" d="${SHAPE[worker.job.s].d}" fill="#1238e6"/>` : ''}`;
  }

  const say = (text, x) => { chat.textContent = text; chat.classList.add('on'); const w = chat.offsetWidth; chat.style.transform = `translate(${Math.max(10, Math.min(W - w - 10, x + (x > W * 0.6 ? -w - 26 : 30)))}px,${Math.max(-60, lineY(x) - 92 - chat.offsetHeight / 2)}px)`; };

  function drop(it) {
    if (it.state !== 'up') return;
    Object.assign(it, { state: 'fall', fx: it.x, fy: lineY(it.x), vy: -120, r: it.a, k: 0 });
    // Each lands on the card that says what to do about it.
    const card = cards()[all.indexOf(it.d)], b = box.getBoundingClientRect(), c = card?.getBoundingClientRect();
    Object.assign(it, { card, left: 1, lie: it.x > W / 2 ? 0.5 : -0.5, to: c ? c.left - b.left + c.width / 2 : it.x, land: c ? c.top - b.top - 40 * scale : H + 60 });
    if (it.fix) queue.push(it); wait = 1.4; v[node(it.x)] -= 500; chat.classList.remove('on');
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
        if (it.fy < it.land) { it.vy += 1900 * dt; it.fy += it.vy * dt; it.fx += (it.to - it.fx) * Math.min(1, 7 * dt); it.r += (it.lie - it.r) * Math.min(1, 7 * dt); if (it.fy >= it.land) { mark(it.card); note(it.x, 0.7); } }
        else { it.fy += 160 * dt; it.left -= dt * 4; if (it.left <= 0) { it.left = 0; it.state = 'gone'; } }
      }
    }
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
        const it = worker.job; it.state = 'up'; it.fixed = true; it.look = it.fix; it.wear = 0; it.a = 0.35; it.w = 0; dress(it, it.fix); pegs(it); v[node(it.x)] += 260;
        note(it.x); say(it.say, it.x); worker.mode = 'talk'; worker.left = 2.5;
      }
    } else if ((worker.left -= dt) <= 0) { chat.classList.remove('on'); queue.sort((a, b) => a.x - b.x); worker.job = queue.shift() ?? null; worker.mode = 'walk'; }
  }
  const hanging = () => items.some((i) => i.bad && i.state === 'up');
  function done() { shakeButton.textContent = hanging() ? 'Shake the wire' : 'Hang them again'; if (!hanging()) told(end); }

  function loop(now) {
    raf = 0; const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; acc += dt;
    while (acc > 1 / 240) { step(1 / 240); acc -= 1 / 240; }
    if (shaking < 0) shaking = 0;
    crewStep(dt); draw();
    let e = 0; for (let i = 0; i < N; i++) e += Math.abs(v[i]) + Math.abs(y[i]) * 4; for (const it of items) e += it.state === 'fall' ? 1e4 : it.state === 'up' ? (Math.abs(it.w) + Math.abs(it.a)) * 60 : 0;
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
  soundButton.addEventListener('click', () => { on = !on; soundButton.textContent = on ? 'Sound on' : 'Sound off'; soundButton.setAttribute('aria-pressed', on); if (on) { unlock(); note(W / 2); } });

  const swapAll = (fixed) => { for (const it of items) if (it.d.c === 'red') { if (fixed && !it.fix) { it.state = 'gone'; continue; } it.state = 'up'; it.fixed = fixed; it.look = fixed ? it.fix : it.d; it.wear = 0; dress(it, it.look); pegs(it); it.a = still ? 0 : 0.5; } queue = []; };
  shakeButton.addEventListener('click', () => {
    unlock();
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
      const p = at(e); if (p.x > endX || p.y < lineY(p.x) - 70 || p.y > lineY(p.x) + 190 * scale) return;
      unlock(); const i = node(p.x); grab = { i, off: p.y - y[i], y: y[i], id: e.pointerId, top: 0 }; if (e.pointerType === 'mouse') { grab.off = Math.min(grab.off, p.y); svg.style.cursor = 'grabbing'; }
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
        // A tap says what the thing is, and points to its card.
        const it = items.find((o) => o.state === 'up' && Math.abs(o.x - was.x) < SHAPE[o.s].w * scale);
        if (it && !worker && !queue.length) { say(it.fixed ? `${it.fix.n.join(' ')}: ${it.fix.t.join(' ').toLowerCase()}.` : it.say, it.x); clearTimeout(chatOff); chatOff = setTimeout(() => { if (!worker) chat.classList.remove('on'); }, 4200); if (it.bad) mark(cards()[all.indexOf(it.d)]); }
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
  /** Hangs up something else. `shaken` shakes it once it is up; `words` are read out when the bad ones are gone. */
  function hang(next, { on, words, shaken = false }) {
    all = next; cards = on; end = words; items = []; shaking = 0; grab = null; size(); chat.classList.remove('on');
    shakeButton.hidden = !all.some((i) => i.c === 'red'); shakeButton.textContent = 'Shake the wire';
    if (still) return;
    items.forEach((it, k) => { it.a = k % 2 ? 0.5 : -0.5; }); v[Math.round(N / 2)] = 700; start();
    if (shaken && hanging()) { const mine = items; setTimeout(() => { if (items === mine && !grab) shake(); }, 1100); }
  }
  return { size, hello, hang };
}
