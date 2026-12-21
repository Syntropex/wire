// Model shutdowns, from each provider's own page. Only model names, dates and replacements are read.
import { get } from '../http.mjs';

const MODEL = /^[a-z0-9][a-z0-9._-]{1,79}$/i;
const day = (text) => {
  const m = /([A-Z][a-z]{2,8})\.? (\d{1,2}), (\d{4})/.exec(text ?? '');
  const t = m && Date.parse(`${m[1].slice(0, 3)} ${m[2]}, ${m[3]} UTC`);
  return t ? new Date(t).toISOString().slice(0, 10) : null;
};
const ids = (cell) => [...(cell ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((id) => MODEL.test(id));
const rows = (md) => md.split('\n').filter((l) => /^\s*\|/.test(l) && !/^\s*\|\s*:?-/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));

export function openai(md) {
  const out = [];
  for (const [when, what, a, b] of rows(md.split(/^## /m).filter((s) => /^(Upcoming|Past) deprecations/.test(s)).join('\n'))) {
    const date = day(when);
    // Upcoming tables have a status column before the replacement; past ones do not.
    const swap = /^(Deprecated|Shutdown|Active)\b/.test(a ?? '') ? b : a;
    if (date) for (const id of ids(what)) out.push({ id, date, replacements: ids(swap).filter((r) => r !== id).slice(0, 3) });
  }
  return out;
}

export function anthropic(md) {
  const swaps = new Map();
  const all = rows(md);
  for (const [, model, swap] of all) if (swap) for (const id of ids(model)) swaps.set(id, ids(swap).slice(0, 3));
  return all.filter((r) => r.length === 4 && /^(Deprecated|Retired)$/.test(r[1]) && MODEL.test(r[0]) && day(r[3]) && !/not sooner/i.test(r[3]))
    .map(([id, , , when]) => ({ id, date: day(when), replacements: swaps.get(id) ?? [] }));
}

export function google(md) {
  const out = [];
  for (const part of md.split(/^#{2,3} /m)) {
    if (!/^Deprecated (models|agents)/.test(part)) continue;    // elsewhere a date is only the earliest possible
    for (const [, row] of part.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
      const cells = row.split(/<t[hd][^>]*>/).slice(1).map((c) => c.replace(/<[^>]+>/g, ' ').trim());
      const date = day(cells[2]);
      if (date) for (const id of ids(cells[0])) out.push({ id, date, replacements: [...new Set(ids(cells[3]))].filter((r) => r !== id && !r.startsWith('v1')).slice(0, 3) });
    }
  }
  return out;
}

const PAGES = [
  ['OpenAI', 'https://developers.openai.com/api/docs/deprecations', openai],
  ['Anthropic', 'https://platform.claude.com/docs/en/about-claude/model-deprecations', anthropic],
  ['Google', 'https://ai.google.dev/gemini-api/docs/deprecations', google],
];

export const providers = PAGES.map(([provider, url, read]) => ({
  provider,
  async read(before = []) {
    const list = read(await get(url + (provider === 'Google' ? '.md.txt' : '.md'), { json: false }));
    // A page that suddenly says far less has changed its layout, not its mind.
    if (!list.length || list.length < before.length / 2) throw new Error(`${provider}'s shutdown page changed its format`);
    const one = new Map();
    for (const m of list) if (!one.has(m.id)) one.set(m.id, { provider, ...m, url });
    return [...one.values()];
  },
}));
