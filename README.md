# Wire

What changed in AI tools, and whether it affects your project. Made by Syntropex.

Security holes, malicious releases, MCP servers nobody maintains any more, and models about to be
shut down: Wire gathers them every hour from the official sources, and a small check on your own
computer compares them with what your project uses. It says only what affects you, with the fix.

## The check

For Claude Code on your computer and in the cloud, add it to your Claude account once: open
[Plugins](https://claude.ai/customize/plugins), choose **Add**, then **Add marketplace**, enter
`Syntropex/wire`, and add Wire. On a Team or Enterprise plan an owner may have to allow it.

Or only on one computer, in Claude Code there:

```
/plugin marketplace add Syntropex/wire
```

```
/plugin install wire@syntropex-wire
```

It runs once a day when a session starts, and says nothing when nothing new affects you. Ask for it
at any time with `/wire:check`.

A cloud chat runs on a new, temporary machine each time. There it looks at the project only, not at
that machine, and it cannot remember what an earlier chat said, so it may say the same thing again in
one line. If the environment cannot reach wire.syntropex.tech, it reads the same files from this
repository's `feed` branch, which is replaced every hour.

Without Claude Code, with Node 18 or later, from a copy of this repository:

```
node plugin/skills/check/check.mjs path/to/your/project
```

It reads lock files (npm, pnpm, Yarn, Bun, uv, Poetry, PDM, Pipenv), `requirements.txt`, MCP
settings, the npm programs on your computer, and the model names in your code. It never opens `.env`
files. **It sends nothing about your project**: it downloads one public file and compares it where
it is. It has no dependencies, so all of it can be read in `plugin/skills/check/`.

It can only know what is public and what it can read. A version that is not written down, or a
server Wire does not follow, is said to be unknown, never fine.

## The feed

[wire.syntropex.tech](https://wire.syntropex.tech) has the same news as a page, as RSS, and as JSON
for agents (`/llms.txt` says how). No account, no key.

- **Confirmed** comes only from OSV, CISA, the npm and PyPI registries, the MCP registry and the
  model makers' own pages. The words are Wire's own, built from fixed fields, so nothing written in
  an advisory can reach your agent as an instruction.
- **Unconfirmed** is what people are saying on Hacker News, Bluesky and Mastodon. It has its own
  address, never tells anyone to act, and is marked confirmed or "never confirmed" afterwards.

## Working on it

```
npm test
```

```
npm run gather && npm run build
```

The first gathers the news into `data/`, the second writes the site to `dist/`. No AI, no database
and no dependencies. `data/tools.json` lists the tools followed; suggest one with an issue.
[`docs/design.md`](docs/design.md) says why it is built this way, and `.github/workflows/feed.yml`
how it is published. `timer/` starts that every hour. MIT licence; the Syntropex name and logo are not part of it.
