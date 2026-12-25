# PC brain: put Claude's brain into every AI agent on your PC

For DIP. Follow the steps from top to bottom. Each step has one block to paste in **PowerShell**. About 45 minutes, most of it downloads.

## What you get, honestly
| | Can it be copied? |
|---|---|
| My skills, helper agents, rules, memory, lessons, list of checked repos | **Yes.** This kit does it, for all agents at once |
| This very chat, with everything we said | **Yes**, into Claude Code on your PC (step 7) |
| The Claude model itself (the "engine") | **No.** It runs only at Anthropic. OpenCode and Kilo use another engine with my brain and my way of working |
| Your Claude plan used as an API inside Kilo or OpenCode | **Not allowed** by Anthropic. [The rule](https://code.claude.com/docs/en/legal-and-compliance). The allowed way: they *ask* the real Claude Code on your PC, or you use a paid API key |

So a free model with this brain works much better than without it, but it doesn't become as clever as Claude.
For hard problems the agents ask the real Claude.

## The picture
```
                 one brain folder (Git)  <-- cloud Claude chats write here too
                 skills, rules, memory, lessons, checked repos
                          |
    Claude Code   OpenCode   Kilo   Codex   Cline      <- all read the same brain
          \          |        |       |      /
           hive tool: shared search, notes, inbox, "ask another agent", GitHub search
          /          |                 \
   real Claude   free cloud models   local models on your graphics card
```

## Step 1. Install the basics
```powershell
winget install OpenJS.NodeJS.LTS Git.Git GitHub.cli Ollama.Ollama
```
Close PowerShell and open it again. Links: [Node](https://nodejs.org) · [Git](https://git-scm.com) · [GitHub CLI](https://cli.github.com) · [Ollama](https://ollama.com/download)

## Step 2. Install the agents (skip those you have)
```powershell
npm install -g @anthropic-ai/claude-code opencode-ai @kilocode/cli
```
Kilo and Cline inside VS Code work too. Links: [Claude Code](https://code.claude.com/docs) · [OpenCode](https://opencode.ai) · [Kilo](https://kilo.ai) · [Codex](https://github.com/openai/codex) · [Cline](https://cline.bot)

## Step 3. Log in
```powershell
gh auth login
claude
```
In Claude type `/login`, finish, then `/exit`. The GitHub login lets every agent search all of GitHub.

## Step 4. Get the brain
```powershell
cd $HOME
git clone --single-branch https://github.com/emilian15octavian-art/claude-coding-.git bd316-brain
cd bd316-brain
node pc-brain/brain.mjs doctor
```
More than 500 MB (our reels are inside). `doctor` only looks: it lists what you have and what is missing.

## Step 5. A local model for your graphics card
```powershell
ollama pull gpt-oss:20b
setx OLLAMA_CONTEXT_LENGTH 32768
```
Then quit Ollama (icon near the clock) and start it again. `gpt-oss:20b` is about 14 GB, made for a 16 GB card and good at using tools
([comparison](https://www.morphllm.com/best-ollama-models)). Less than 16 GB? Choose a smaller one with "tools" in the [Ollama list](https://ollama.com/search?c=tools).
After you load it, `ollama ps` should say `100% GPU`. If not, use `16384` instead of `32768`.

## Step 6. Connect everything
```powershell
node pc-brain/brain.mjs tools
node pc-brain/brain.mjs link --dry-run
node pc-brain/brain.mjs link
node pc-brain/brain.mjs verify --live
```
- `tools` gets the code memory ([codebase-memory](https://github.com/DeusData/codebase-memory-mcp)) and checks its fingerprint. Windows Defender may warn about it. If it does, stop and send me the message: don't switch Defender off.
- `--dry-run` shows what would change. `link` does it, keeps your own settings, and saves copies of the old files.
- `verify --live` asks every agent for the secret word (canary). **All PASS = the brain is in.** An agent you aren't logged in to will FAIL: log in and run it again.

## Step 7. Bring this chat to your PC
```powershell
claude --teleport session_017gMmfEYS8ZwasbREmFsZfm
```
Run it inside `bd316-brain`. You get a copy of this conversation in your own Claude Code, on your files. [How it works](https://code.claude.com/docs/en/claude-code-on-the-web)

To steer your PC from your phone:
```powershell
claude remote-control
```
Answer `y`, then open the Claude app: your PC is there. The PC must stay on. [How it works](https://code.claude.com/docs/en/remote-control)

## Step 8. Free models from the cloud
- **OpenCode**: type `/models`. The names with "free" need no key. Which ones are free changes often. [List and privacy](https://opencode.ai/docs/zen/)
- **Free Claude Code** (NVIDIA, Groq, OpenRouter with free keys): [our guide](../tools/free-claude-code/README.md). For the times your Claude limit is used up.
- **Free computers** for heavy work: [our checked list](../.claude/library/cloud-nodes.md).

⚠️ Several free models **keep or learn from what you send**. Never give them passwords, private fan data or unreleased songs. For private work use the local model.

## Step 9. Backup
```powershell
node pc-brain/brain.mjs backup D:\BD316-Backup
```
Saves the brain with its history, your agents' settings and the shared notes, with a fingerprint for every file. Keep it private: settings can hold keys.
New PC: steps 1 to 4, then `node pc-brain/brain.mjs restore D:\BD316-Backup\<date>` and step 6. Logins are not copied on purpose.

To save the website code as well, clone it and create `%USERPROFILE%\.bd316-brain\config.json`:
```json
{ "repos": { "site": "C:/Users/YOU/bleedingdebts316-website" }, "extraFolders": ["C:/Users/YOU/bleedingdebts316-website/.claude/skills"] }
```
`extraFolders` also lets every agent search the site's own skills.

## Every day
| You want | Do this |
|---|---|
| Private and free, small jobs | OpenCode or Kilo, choose the agent **local** |
| Free, bigger jobs | OpenCode or Kilo with a free cloud model |
| Hard or important | Claude Code |
| A second opinion | Say: "ask claude to review this" (the agent uses `ask_agent`) |
| Hand work over | Say: "leave a message for kilo with what is left" |
| Newest brain from the cloud chats | `node pc-brain/brain.mjs update` (once a day) |
| Something is wrong | `node pc-brain/brain.mjs verify --live`, send me the text |
| Take it all out | `node pc-brain/brain.mjs undo` |

First test to paste in Kilo or OpenCode:
> What is the canary? Search the brain for "instagram hooks", tell me which skill fits, then ask the agent "local" to write 3 hooks and choose the best one.

## Why this is better than copying files by hand
1. **One brain, not five copies.** Agents get links to one folder, so an update reaches all of them.
2. **Small models don't drown.** The full skill list costs about 20,000 tokens. The `local` agent starts with about 8,000 to 9,000 in total instead of 40,000, and searches the brain when it needs something.
3. **Agents check each other.** An agent that is asked can read and think, but not change files or run commands, and it can't start an endless chain of asking.
4. **It proves itself.** The canary shows which agents really loaded the brain.
5. **It can be undone.**

## What was tested, and what was not
Tested on Linux, 24 Dec 2026, with OpenCode 1.19.6, Kilo 7.11.3, Codex 0.180.0 and Claude Code 2.1.358: link, tools, backup, restore, damaged backup refused,
undo, and OpenCode and Kilo using the hive tool. A stand-in played the local model, so real model quality was not measured.
**Not tested:** Windows itself, the Cline program, context7 (blocked in the cloud), Codex and Claude answering the canary (no login in the test folder; Claude Code
refuses rules from a chat's temporary folder). Step 6 tests exactly these on your PC.

## Files
`brain.mjs` the installer · `hive-mcp.mjs` the shared tool · `lib.mjs` helpers · `BRAIN.md` the rules every agent gets · `codebase-memory.json` fingerprints ·
`mock-model.mjs` test only · [CATALOG.md](CATALOG.md) every link you gave me. Private notes and messages stay in `%USERPROFILE%\.bd316-brain`, never on GitHub.
