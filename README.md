<p align="center"><a href="https://wire.syntropex.tech"><picture><source media="(max-width: 600px)" srcset="docs/pictures/banner-phone.png"><img src="docs/pictures/banner.png" width="100%" alt="Wire by Syntropex. Does anything today affect your project? A free daily check for the AI tools you build with. Beside it, a real warning: litellm 1.82.8 is a release with malicious code in it."></picture></a></p>

# Wire

**A free daily check for the AI tools your project depends on.** It looks for security holes, malicious
releases, MCP servers nobody maintains any more, and models about to be shut down. It tells you only
what affects you, with the fix, and sends nothing about your project.

[**See today's news**](https://wire.syntropex.tech) · [Add the check](#add-it) · [What it sends](#what-it-reads-and-what-it-sends) · [RSS](https://wire.syntropex.tech/feed.xml) · [For agents](https://wire.syntropex.tech/llms.txt)

## What it says

<p><picture><source media="(max-width: 600px)" srcset="docs/pictures/check-phone.png"><img src="docs/pictures/check.png" width="100%" alt="What a Wire check answers. Three things affect this project: litellm 1.82.8 has malicious code in it, found in requirements.txt. The model gpt-4o shuts down on January 14, 2027, used in src/chat.py line 2. The MCP server server-filesystem 2025.3.28 has 2 known security problems, found in .mcp.json."></picture></p>

A real answer, from a small made-up project. When nothing new affects you, it says nothing.

## Add it

It works with the assistant you already use.

### Try it once

In your project's folder, with Node 18 or later:

```
npx @syntropex/wire
```

It downloads the check from [npm](https://www.npmjs.com/package/@syntropex/wire), looks at the folder you are in,
and adds nothing to your project. Put a folder after it to check that one, or `--help` to see the rest.

### Let your assistant do it

Copy this and paste it into the AI assistant you use. It explains Wire and adds it for you, or guides you if it
can't.

<details>
<summary><b>The setup prompt</b></summary>

```text
Please set up Wire for me. If you can't do it yourself, guide me through it.

What it is: Wire is a free, open-source daily check for the AI tools a project depends on. It compares today's news (malicious releases, security holes, MCP servers with known problems, models about to shut down) with what my project uses, on my own computer, and tells me only what affects me. It sends nothing about my project, and needs no account or key.
Site: https://wire.syntropex.tech
Code: https://github.com/Syntropex/wire

How to add it ("the person" is me):
- Claude Code: run `claude plugin marketplace add Syntropex/wire`, then `claude plugin install wire@syntropex-wire`. In a cloud chat that would not last, so have the person open https://claude.ai/customize/plugins, choose Add, then Add marketplace, enter Syntropex/wire and add Wire.
- OpenAI Codex: run `codex plugin marketplace add Syntropex/wire`, then `codex plugin add wire@syntropex-wire`. The daily check starts only after the person types /hooks in Codex and trusts Wire's.
- Google Antigravity: run `agy plugin install https://github.com/Syntropex/wire`.
- Gemini CLI, Cursor, Copilot and most others with a terminal: run `npx skills add Syntropex/wire -g -y`. This has no daily check of its own, so offer to schedule one if you can.
- No terminal, such as a chat on a website: Wire can't check a project from there. Ask which of these the person codes with, and guide them through adding it and asking for the check there.

What I'd like you to do:
1. Tell me in a sentence or two what Wire is and what you are about to run. Look at the code first if you want to.
2. Follow the line for the assistant you are. Do what you can yourself, and give me the rest one plain step at a time.
3. Run a Wire check on this project and tell me what affects it. If Wire only loads in a new chat, tell me to start one and ask for a Wire check.
4. Change nothing in my project without asking me first, and don't ask me to paste its files or a list of what it uses. The check runs on my computer so that stays there.
```

</details>

Or add it yourself:

### Claude Code

On your computer and in the cloud, added to your Claude account once:

1. Open [Plugins](https://claude.ai/customize/plugins), choose **Add**, then **Add marketplace**.
2. Enter `Syntropex/wire`.
3. Add Wire, then start a new chat.

It checks once a day when a session starts. Ask at any time with `/wire:check`. On a Team or Enterprise
plan an owner may have to allow it.

<details>
<summary>Or only on one computer</summary>

In Claude Code there:

```
/plugin marketplace add Syntropex/wire
```

```
/plugin install wire@syntropex-wire
```

</details>

### OpenAI Codex

```
codex plugin marketplace add Syntropex/wire
```

```
codex plugin add wire@syntropex-wire
```

For the daily check, type `/hooks` in Codex and trust Wire's. Or ask for a Wire check at any time. If Codex
asks to let it go online, that is to fetch Wire's public list.

### Google Antigravity

```
agy plugin install https://github.com/Syntropex/wire
```

Then ask for a Wire check at any time. It is also set to check once a day, when a chat starts.

### Gemini CLI, Cursor, GitHub Copilot and others

```
npx skills add Syntropex/wire
```

Then ask for a Wire check. That installer is made by Vercel, and counts installs. For a daily check, put
"run a Wire check on this project" in your agent's scheduled tasks.

### No assistant

Run the [one-line check](#try-it-once) whenever you like, or from a copy of this repository:

```
node plugin/skills/check/check.mjs path/to/your/project
```

- Models named only in tests, docs or examples, or only in long lists of models, are summed up in a line. `--all`
  shows every one and where it is.
- `--json` gives the whole answer as data.

## Already use Dependabot?

Keep it. Dependabot, `npm audit` and OSV-Scanner check all your packages. Wire is for the AI parts of a project, and
adds what those are not made for:

- **Models about to shut down:** the file and line that names one, the date it stops, and what its maker suggests.
- **MCP servers** in your assistant's settings: known problems, and ones their makers abandoned.
- **AI tools outside your lock file:** installed by a Dockerfile, a script, a notebook or a workflow.

It leaves them every package that is not an AI tool, and opening the pull request that fixes one. Much of its security
data is the same: it comes from [OSV](https://osv.dev), which also carries GitHub's advisories.

## What it follows

<p>
<img src="docs/pictures/security.png" width="23%" alt="Cut-paper art: a wall with a piece gone from it">
<img src="docs/pictures/shutdowns.png" width="23%" alt="Cut-paper art: the sun going down">
<img src="docs/pictures/releases.png" width="23%" alt="Cut-paper art: new shoots, each taller than the last">
<img src="docs/pictures/research.png" width="23%" alt="Cut-paper art: something far off, looked at closely">
</p>

- **Security.** Holes and malicious releases in well-known AI tools and published MCP servers.
- **Shutdowns.** The day a model stops working, and what its maker suggests instead.
- **Releases.** New versions of the tools it follows, leaving out small fixes.
- **Research.** The papers most people voted for lately.

The check uses the first two. All four are on the page, as RSS, and as JSON for agents. No account, no key.

<a href="https://wire.syntropex.tech"><img src="docs/pictures/news.png" width="100%" alt="The Security and Model shutdowns parts of wire.syntropex.tech, each item with what to do and its date"></a>

## What it reads, and what it sends

**It sends nothing about your project.** It downloads public files, the same for everyone, and compares
them where your project is. It has no dependencies, so you can read all of it in
[`plugin/skills/check/`](plugin/skills/check/).

- **Reads:** lock files (npm, pnpm, Yarn, Bun, Deno, uv, Poetry, PDM, Pipenv), `package.json`,
  `pyproject.toml` and requirements files, MCP settings, the npm programs on your computer, and the model
  names in your code. Also packages your code imports by address (`npm:`, esm.sh, jsDelivr, unpkg), and the
  install commands in Dockerfiles, GitHub workflows, shell scripts and notebooks, which it reads and never runs.
- **Does not read yet:** conda's `environment.yml` and `setup.py`.
- **Never opens** `.env` files.
- **Never says "all clear" when it does not know.** It can only know what is public and what it can read. A
  version that is not written down, or a server it does not follow, is said to be unknown.

<details>
<summary><b>In a cloud chat</b></summary>

A cloud chat runs on a new, temporary machine each time. There it looks at the project only, not at that
machine, and it cannot remember what an earlier chat said, so it may say the same thing again in one line.
If the environment cannot reach wire.syntropex.tech, it reads the same files from this repository's `feed`
branch.

</details>

## Where the news comes from

- **Confirmed** comes only from OSV, CISA, the npm and PyPI registries, the MCP registry and the model
  makers' own pages. The words are Wire's own, built from fixed fields, so nothing written in an advisory
  can reach your agent as an instruction.
- **[Unconfirmed](https://wire.syntropex.tech/unconfirmed)** is what people are saying on Hacker News,
  Bluesky and Mastodon. It has its own address, never tells anyone to act, and is marked confirmed or
  "never confirmed" afterwards.

No AI writes or sorts any of it. Wire is made by [Syntropex](https://syntropex.tech), a small lab that builds tools
for people and their agents.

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
how it is published. `timer/` starts that every hour, and emails the owner if it stops. `visits/` counts visits to the page,
without cookies and without anything about the visitor. MIT licence; the Syntropex name and logo are not part of it.
