# Wire: design

Agreed December 21, 2026.

**Why.** AI news and AI-driven attacks move faster than people can follow. Wire is one trusted place
a person, or their agent on a daily check, can ask: *does anything today affect my project?* It has
to be useful enough to spread without paid adverts, and to run without anyone looking after it.

## What it is

1. **The check** (`plugin/`): a free skill people add to their agent. Once a day it reads Wire's feed
   and compares it with the project **on the person's own computer**. Wire never learns what they use.
2. **The feed** (wire.syntropex.tech): one page, RSS, and plain JSON for agents, for everything, one
   section or one tool.

It covers the AI tools a project depends on: models, MCP servers, coding assistants, agent
frameworks and AI libraries. Ordinary packages are Dependabot's job.

| Section | Source |
| --- | --- |
| Security | OSV (which carries GitHub's advisories and malware reports) for the tools in `data/tools.json` and every npm and PyPI package in the official MCP registry; CISA's list marks what is being exploited |
| Model shutdowns | OpenAI's, Anthropic's and Google's own deprecation pages |
| Releases | npm and PyPI, for the tools in `data/tools.json` |
| Research | The day's most upvoted papers on Hugging Face |
| Unconfirmed (apart) | Hacker News, Bluesky and Mastodon |

## Rules

- **No AI, no database, no cost.** GitHub Actions gathers every hour and publishes plain files.
- **Our words, their facts.** Headlines are built from checked fields. No sentence from an advisory
  or a post is copied. Paper titles are the one exception; they are cut short and never reach the check.
- **Unconfirmed never tells anyone to act**, has its own address, and links to the discussion, never
  to what a post links to. An item is confirmed when an official source backs it, or is marked never
  confirmed after 14 days. The tally is public.
- **Only exact matches warn.** What could not be checked is said plainly, never counted as clear.
- **Silence is never "all clear".** Everything carries the time it was updated and is out of date
  after 6 hours. A source that fails keeps its last good data and is named.
- **Not search-engine spam.** Only the main pages may be indexed; there is no page per item.

## In cloud chats

Agreed December 21, 2026. People should add Wire once and have it everywhere, cloud chats included.

- **Added to the Claude account.** Claude loads an account's plugins in cloud chats and on the
  person's computer. A cloud chat does not add the marketplaces a repository lists in its settings,
  so asking people to commit a file would not work.
- **A copy of the feed on GitHub.** By default a cloud chat reaches only a short list of sites. Ours
  is not on it and GitHub is. The `feed` branch has the check's two files, in one commit that is
  replaced every hour. The check reads the site first.
- **The project only.** The machine is temporary, so its programs and settings are left alone. It
  cannot remember earlier chats, so nothing is called new and the agent says it in one line.

Left for later: a GitHub job for people who use no assistant.

## In other assistants

Asked for by the owner on December 22, 2026: Wire is not only for Claude. There is one plugin folder, and
each tool reads it as it is, so there is nothing to keep in step.

- **Codex** (0.179) reads the same marketplace file and hook. It runs a plugin's hook only after the person
  trusts it.
- **Antigravity** (1.6) turns the plugin into its own kind when it is installed. It starts the hook in the
  plugin's folder and takes only its own shape of answer, so the check reads where the project is from
  standard input and answers in the shape it was asked in. With several folders open it looks at the first.
- **Everything else** takes the skill alone, through `npx skills`, which has no daily check.

## The setup prompt

Asked for by the owner on December 23, 2026. The page and the README lead with one prompt to paste into any
assistant: what Wire is, how to add it to each assistant, and to guide the person where it cannot. It carries
the steps itself, so it works in an assistant that cannot open the site. It asks the assistant to say what it
will run first and to change nothing in the project unasked. `src/setup.mjs` holds it for the page, the README
and `llms.txt`.

## Big projects

Found on December 24, 2026, by running the check on well-known public projects: one got 72 separate answers, and the
first was a name in a test. So the project's own code comes first, a model named only in tests, docs, examples or
issue forms is summed up in one line, and so is one found only in files that name eight or more ending models, which
are lists. The daily check leaves out the first kind. Nothing is dropped: the line gives the names, `--all` and
`--json` give everything, and a security problem is never summed up.

## The page

Redesigned on December 24, 2026; the owner picked it from a set of new looks for the lab's sites. It has its own look,
not the lab's Graphite: white, cobalt and black, in Anybody and Familjen Grotesk, and **red only for something that is
wrong**.

- **Urgent and useful first** (the owner, December 24, 2026, of the first version: "a bit messy and most of the
  important and urgent stuff and ease of access stuff is at the very bottom"). The first screen has the setup prompt, the
  wire with the controls for checking your own files, and the start of "Urgent now". Then having it checked every day,
  all the news, and security and trust. Keep the page short, straight and in that order.
- **The wire is the check** (the owner, the same day: "make the wire function better or more logical"). It hangs in one
  place, and what falls off it is always explained right under it. At first the red things on it are exactly the "Urgent
  now" cards (`urgent` and `hang` in `src/line.mjs`): the newest malicious release, the newest serious hole and the next
  two shutdowns. When someone opens files, drops a folder or pastes a list, their own packages hang there instead. Shaken,
  each red thing falls onto its own card, and a lineworker hangs up what to use instead, if there is anything. A tap says
  what a thing is. `site/pieces.js` turns findings into things to hang, for both. What is said of the news is what the
  daily check finds, and a new version with a known hole is never hung up as good.
- **Bulbs, not washing** (the owner, December 25, 2026, who asked whether to change it from clothes: a red shirt has to be
  explained and a broken bulb does not). Each thing is a bulb with a tag: lit when nothing is listed, cracked for a known
  hole, smashed for a malicious release, dimming for a model about to end, off when it can't be told. Only the tag has
  words. A tap breaks a bulb, any bulb, and the lineworker screws in what to use instead, or the same one again if nothing
  was wrong with it. Yellow is only ever light. Flat: no glow, and nothing flickers.
- `site/toy.js` moves the wire: one loop, stopped at rest, off screen and on a hidden tab. Sound is made only after a
  press. Reduced motion swaps the things with no movement. With no script the wire is gone, and the cards say it all.
- **Checking your own files.** `site/check.js` reads them in the browser and compares them with `/v1/check.json`, the daily
  check's own list. Nothing is sent. `site/versions.js` and `site/commands.js` are links to the check's own code; the
  build copies them, with the one thing `commands` asks Node for replaced (`inBrowser`), and fails if they ever need more.
  A folder is read by the check's rules for what to skip, and a `.env` file is never opened. The lock file counts, not the
  range in `package.json`. It does not look at programs installed on the computer, settings in the home folder, or
  Codex's settings, which the daily check does. Tests hold the two to the same answers. It says what it could not tell,
  and when the list is old, as the check does.
- **Security and trust is one area of its own, last** (the owner, the same day). It took the place of the short answers, so
  nothing is said twice. Every line in it is a promise about the code: change one only with the other. A test holds the
  page to the ones that can be tested (no other packages, one note written, `.env` never opened, nothing sent).
- **Several holes in one package are one row** in the security news (`grouped`), with each of them inside. The feeds and
  the data still have them one by one.
- The content security policy allows no script, style or font from anywhere else, and none written into the page.

`node art/pictures.mjs` retakes the pictures in the README and the card a shared link shows.

## What starts the update

GitHub's own schedule never fired in the first hours, on two different times, though the same update ran
every time it was started by hand. So a small timer on Cloudflare (`timer/`, the Worker `wire-timer`) asks
GitHub to run it at 13 minutes past every hour. It has no address and holds one key, which can only run this
repository's actions. GitHub's schedule is left on as a second chance; two updates in an hour do no harm. If
both stop, the page and the check say the news is out of date after 6 hours.

The same timer writes to the owner when something stops (`timer/watch.mjs`), because GitHub cannot say that it
did not run. Every hour it reads `/v1/status.json` from the live site and sends an email when the news is more
than 6 hours old (then once a day), when one source has not answered for a day (then once a week), when the
site cannot be read, when GitHub refuses the key, and when the key is about to run out. It keeps no record of
what it sent: each warning is due at set ages of the problem, so it goes out once. The address is the secret
`WARN_TO`, never in this repository. If the timer itself stops, nothing writes; the page and the check still
say that the news is old.

## Counting visits

Asked for by the owner on December 23, 2026, to see whether people come and from where. When a page opens, it
sends one line to `/seen`: which of the two pages, the name of the site that linked here, and a `?ref=` tag if
the link had one. A small Worker of its own (`visits/`, `wire-visits`) adds one to that day's total in the
lab's existing count for its sites. No cookie, no address, no browser, no identifier, and the Worker keeps no
log of requests. The check, the RSS and the data files are not counted.

The count is kept apart on purpose: the pages stay plain files, so if the counter breaks or runs out of its
free allowance, only the count is lost. It is the one thing about Wire that a database holds.

## Approaches considered

- **Static files from GitHub Actions (picked).** Static files are free and unlimited on Cloudflare.
- A server with a database: a little fresher, but more to run and more that can break.
- Inside another Syntropex project: Wire reads the open web, so it is kept apart from everything else.

## Not now

Free offers (need checking by hand), a weekly written piece, Reddit and X, and malicious agent skills
(there is no official list to read yet).
