// What hangs on the wire: for each thing a bulb and a tag. `s` is the bulb (lit, cracked for a hole, smashed for a
// malicious release, dim for a model about to end, off when it can't be told), `c` the tag's colour, `n` the name on
// the tag and `t` what is wrong. Used when the site is built, for what is
// in the news, and in the page, for what a person has checked. Pure.
const DAY = { timeZone: 'UTC', month: 'short', day: 'numeric' };
const cut = (s, most) => (s.length > most ? `${s.slice(0, most - 1)}…` : s);

/** A long name on two lines, broken at a dash. */
export function wrap(name, most = 14) {
  if (name.length <= most) return [name];
  const cuts = [...name.matchAll(/-/g)].map((m) => m.index).filter((i) => i > 2);
  const at = cuts.sort((a, b) => Math.abs(a - name.length / 2) - Math.abs(b - name.length / 2))[0];
  return at ? [name.slice(0, at), name.slice(at)] : [name];
}
/** A package's name as it fits on a tag: without its scope when it is long. */
export const label = (name) => wrap(name.length > 14 && name.includes('/') ? name.slice(name.indexOf('/') + 1) : name).map((l) => cut(l, 15));

/** The tag's first lines: the version goes beside a short name, and under a long one. */
const named = (name, version) => { const l = label(name); return !version ? l : l.length === 1 && l[0].length + version.length < 15 ? [`${l[0]} ${version}`] : [...l, cut(version, 15)]; };

const good = (name, version) => ({ s: 'lit', c: 'ink', n: named(name, version), t: 'None listed' });
/** The red ones. `fix` is what goes up instead, when there is something. */
export const malicious = (name, version, use) => ({ s: 'smashed', c: 'red', n: named(name, version), t: 'Malicious release', ...(use && { fix: { s: 'lit', c: 'wire', n: named(name, use), t: 'None listed' } }), say: `${name} ${version} has malicious code in it. ${use ? `Use ${use} instead.` : 'Remove it.'}` });
export const holed = (name, version, count, use) => ({ s: 'cracked', c: 'red', n: named(name, version), t: count === 1 ? 'Known hole' : `${count} holes`, ...(use && { fix: { s: 'lit', c: 'wire', n: named(name, use), t: 'None listed' } }), say: `${name}${version ? ` ${version}` : ''} has ${count === 1 ? 'a known hole' : `${count} known holes`}. ${use ? `Use ${use} or later.` : 'No version without one is listed yet.'}` });
export const ending = (id, date, use, now = Date.now()) => {
  const gone = Date.parse(date) + 864e5 <= now, on = new Date(date).toLocaleDateString('en-US', DAY);
  return { s: gone ? 'off' : 'dim', c: 'red', n: label(id), t: gone ? 'Shut down' : `Ends ${on}`, ...(use && { fix: { s: 'lit', c: 'wire', n: label(use), t: 'Suggested' } }), say: `${id} ${gone ? 'was shut down' : 'shuts down'} on ${on}.${use ? ` Its maker suggests ${use}.` : ''}` };
};
export const fresh = (name, version, date) => ({ ...good(name, version), t: `New, ${new Date(date).toLocaleDateString('en-US', DAY)}`, say: `${name} ${version} came out on ${new Date(date).toLocaleDateString('en-US', DAY)}. Nothing is listed against it.` });

/** What a check found, ready to hang: the red ones in the order of the answers under the wire, then the rest. */
export function pieces({ bad, maybe, clean }, now = Date.now()) {
  const red = bad.map((b) => (b.type === 'model' ? ending(b.id, b.date, b.replacements[0], now)
    : b.type === 'dropped' ? { s: 'dim', c: 'red', n: label(b.name), t: 'Not kept up', say: `${b.name} is no longer maintained. Look for a replacement.` }
      : b.list[0].malicious ? malicious(b.name, b.version, b.fixed) : holed(b.name, b.version, b.list.length, b.fixed)));
  const rest = [
    ...maybe.map((m) => ({ s: 'off', c: 'white', n: label(m.name), t: 'Which version?', say: `Wire can't tell which version of ${m.name} you have.` })),
    ...clean.map((c) => { const at = c.indexOf(' '), name = at < 0 ? c : c.slice(0, at); return { ...good(name, at < 0 ? '' : c.slice(at + 1)), say: `Nothing is listed for ${c}.` }; }),
  ];
  return [...red, ...rest.slice(0, 7)];
}

/** What there is room for: red and good in turn, starting with the worst. */
export function choose(line, room) {
  const red = line.filter((i) => i.c === 'red'), rest = line.filter((i) => i.c !== 'red');
  const r = red.slice(0, Math.max(Math.ceil(room / 2), room - rest.length)), g = rest.slice(0, room - r.length), out = [];
  for (let k = 0; k < Math.max(r.length, g.length); k++) out.push(...[r[k], g[k]].filter(Boolean));
  return out;
}
