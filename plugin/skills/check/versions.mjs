// Comparing versions the way npm (semver) and PyPI (PEP 440) do. Each parse returns null for
// something that is not a version, and nothing is ever guessed from a null.

function parseNpm(text) {
  const m = /^[v=\s]*(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text.trim());
  if (!m) return null;
  return { nums: [m[1], m[2] ?? 0, m[3] ?? 0].map(Number), pre: m[4] ? m[4].split('.') : null };
}

function compareNpm(a, b) {
  for (let i = 0; i < 3; i++) if (a.nums[i] !== b.nums[i]) return a.nums[i] < b.nums[i] ? -1 : 1;
  if (!a.pre || !b.pre) return a.pre ? -1 : b.pre ? 1 : 0;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    if (nx && ny) return Number(x) < Number(y) ? -1 : 1;
    if (nx !== ny) return nx ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

const PY = /^v?(?:(\d+)!)?(\d+(?:\.\d+)*)(?:[-_.]?(a|b|c|rc|alpha|beta|pre|preview)[-_.]?(\d*))?(?:-(\d+)|[-_.]?(post|rev|r)[-_.]?(\d*))?(?:[-_.]?(dev)[-_.]?(\d*))?(?:\+[a-z0-9._-]+)?$/i;

function parsePyPI(text) {
  const m = PY.exec(text.trim());
  if (!m) return null;
  const release = m[2].split('.').map(Number);
  while (release.length > 1 && release.at(-1) === 0) release.pop();
  const letter = m[3] && { a: 0, alpha: 0, b: 1, beta: 1 }[m[3].toLowerCase()];
  const pre = m[3] ? [letter ?? 2, Number(m[4] || 0)] : null;
  const post = m[5] !== undefined ? Number(m[5]) : m[6] ? Number(m[7] || 0) : null;
  const dev = m[8] ? Number(m[9] || 0) : null;
  // PEP 440's order: 1.0.dev1 < 1.0a1.dev1 < 1.0a1 < 1.0 < 1.0.post1
  const preKey = pre ?? (post === null && dev !== null ? [-1, 0] : [9, 0]);
  return { epoch: Number(m[1] || 0), release, tail: [...preKey, post ?? -1, dev ?? Infinity] };
}

function comparePyPI(a, b) {
  if (a.epoch !== b.epoch) return a.epoch < b.epoch ? -1 : 1;
  for (let i = 0; i < Math.max(a.release.length, b.release.length); i++) {
    const x = a.release[i] ?? 0, y = b.release[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  for (let i = 0; i < a.tail.length; i++) if (a.tail[i] !== b.tail[i]) return a.tail[i] < b.tail[i] ? -1 : 1;
  return 0;
}

export function parse(eco, text) {
  if (typeof text !== 'string' || text.length > 80) return null;
  return eco === 'npm' ? parseNpm(text) : parsePyPI(text);
}

/** -1, 0 or 1; null when either is not a version. */
export function compare(eco, a, b) {
  const x = parse(eco, a), y = parse(eco, b);
  if (!x || !y) return null;
  return eco === 'npm' ? compareNpm(x, y) : comparePyPI(x, y);
}

export const isStable = (eco, text) => {
  const v = parse(eco, text);
  return Boolean(v) && (eco === 'npm' ? !v.pre : v.tail[0] === 9 && v.tail[3] === Infinity);
};

/**
 * Whether a version is affected. `affected` is { ranges: [{ from, fixed?, last? }], versions: [] }.
 * Returns { hit: true, fixed } | { hit: false } | null when it cannot be told.
 */
export function affects(eco, version, affected) {
  if (!parse(eco, version)) return null;
  if ((affected.versions ?? []).some((v) => compare(eco, v, version) === 0)) return { hit: true, fixed: null };
  let unsure = false;
  for (const r of affected.ranges ?? []) {
    const from = r.from === '0' ? 1 : compare(eco, version, r.from);
    const end = r.fixed ? compare(eco, version, r.fixed) : r.last ? compare(eco, version, r.last) : -1;
    if (from === null || end === null) { unsure = true; continue; }
    if (from >= 0 && (r.last && !r.fixed ? end <= 0 : end < 0)) return { hit: true, fixed: r.fixed ?? null };
  }
  return unsure ? null : { hit: false };
}

/** Package names as each registry compares them. */
export const normal = (eco, name) => (eco === 'PyPI' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name);
