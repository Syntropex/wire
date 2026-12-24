// How to add Wire, in one place: the page's rows, the prompt people paste into their assistant, llms.txt and the
// README (a test compares it) all say the same.
export const ADD = {
  claude: ['claude plugin marketplace add Syntropex/wire', 'claude plugin install wire@syntropex-wire'],
  codex: ['codex plugin marketplace add Syntropex/wire', 'codex plugin add wire@syntropex-wire'],
  antigravity: ['agy plugin install https://github.com/Syntropex/wire'],
  // Without the two letters it asks questions, which an assistant cannot answer.
  others: ['npx skills add Syntropex/wire -g -y'],
};
/** One check with nothing added. npm fetches the package, runs the check in the folder it is started in, and
 *  keeps nothing there. It is on npm because npm 12 refuses packages straight from GitHub (npx github:...). */
export const TRY = 'npx @syntropex/wire';
const run = (which) => ADD[which].map((c) => `\`${c}\``).join(', then ');

export const STEPS = `- Claude Code: run ${run('claude')}. In a cloud chat that would not last, so have the person open https://claude.ai/customize/plugins, choose Add, then Add marketplace, enter Syntropex/wire and add Wire.
- OpenAI Codex: run ${run('codex')}. The daily check starts only after the person types /hooks in Codex and trusts Wire's.
- Google Antigravity: run ${run('antigravity')}.
- Gemini CLI, Cursor, Copilot and most others with a terminal: run ${run('others')}. This has no daily check of its own, so offer to schedule one if you can.
- No terminal, such as a chat on a website: Wire can't check a project from there. Ask which of these the person codes with, and guide them through adding it and asking for the check there.`;

export const PROMPT = `Please set up Wire for me. If you can't do it yourself, guide me through it.

What it is: Wire is a free, open-source daily check for the AI tools a project depends on. It compares today's news (malicious releases, security holes, MCP servers with known problems, models about to shut down) with what my project uses, on my own computer, and tells me only what affects me. It sends nothing about my project, and needs no account or key.
Site: https://wire.syntropex.tech
Code: https://github.com/Syntropex/wire

How to add it ("the person" is me):
${STEPS}

What I'd like you to do:
1. Tell me in a sentence or two what Wire is and what you are about to run. Look at the code first if you want to.
2. Follow the line for the assistant you are. Do what you can yourself, and give me the rest one plain step at a time.
3. Run a Wire check on this project and tell me what affects it. If Wire only loads in a new chat, tell me to start one and ask for a Wire check.
4. Change nothing in my project without asking me first, and don't ask me to paste its files or a list of what it uses. The check runs on my computer so that stays there.`;
