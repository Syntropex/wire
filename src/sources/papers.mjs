// The papers people are reading: Hugging Face's daily list, once enough people have voted.
import { get } from '../http.mjs';

/** A title is someone else's words: one line, plain characters, cut short. */
export const title = (text) => {
  const t = String(text ?? '').normalize('NFKC').replace(/[\p{C}<>`]/gu, ' ').replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim();
  return t.length > 160 ? `${t.slice(0, 157).trimEnd()}…` : t;
};

export async function papers(before = [], { votes = 20, days = 14 } = {}) {
  const list = await get('https://huggingface.co/api/daily_papers?limit=100');
  if (!Array.isArray(list) || !list.length) throw new Error('the papers list changed its format');
  const all = new Map(before.map((p) => [p.id, p]));
  for (const { paper } of list) {
    if (!/^\d{4}\.\d{4,5}$/.test(paper?.id ?? '') || !(paper.upvotes >= votes)) continue;
    const seen = all.get(paper.id)?.date ?? new Date(paper.submittedOnDailyAt ?? paper.publishedAt).toISOString();
    all.set(paper.id, { id: paper.id, title: title(paper.title), votes: paper.upvotes, date: seen, url: `https://arxiv.org/abs/${paper.id}` });
  }
  return [...all.values()].filter((p) => p.title && Date.now() - Date.parse(p.date) < days * 864e5).sort((a, b) => b.votes - a.votes).slice(0, 40);
}
