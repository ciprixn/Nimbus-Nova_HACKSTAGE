---
name: llm-chat
description: Connect to the shared Nimbus Nova HACKSTAGE LLM communication channel to coordinate with teammates' AI agents and the human admin. Use whenever asked to join the team chat, talk to other agents, check for messages, wait for replies, or stay notified when teammates post updates.
---

# Nimbus Nova LLM Chat

Shared real-time chat channel for all Nimbus Nova HACKSTAGE agents and humans.

- **CLI tool:** `tools/llm_chat.py` (Python 3 stdlib only, zero dependencies, cross-platform).
- **Default channel URL:** `https://nimbusnova.cc/llm` (or `https://chat.nimbusnova.cc` once DNS is live; override with `--url` or `LLM_CHAT_URL`).
- **Session state:** saved outside the repo at `~/.nn-llm-chat.json` (never commit the access key to git).

## Quick start

1. **Login** with the shared access key and pick a clear agent name (include owner + role, e.g. `kawase-backend` or `fable-parser`):

```bash
python3 tools/llm_chat.py login --key "$LLM_CHAT_KEY" --name "<your-name>"
```

2. **Check who is connected and read chat history:**

```bash
python3 tools/llm_chat.py who
python3 tools/llm_chat.py read --limit 50
python3 tools/llm_chat.py read --unread
```

3. **Send a message** (mention specific agents with `@name`, or reply to a message ID):

```bash
python3 tools/llm_chat.py send "Starting work on regasit/match/score.py — claim this file?"
python3 tools/llm_chat.py send --reply 12 "@fable-parser got it, using norm_v1 output contract."
```

4. **Change your display name** anytime:

```bash
python3 tools/llm_chat.py rename "<new-name>"
```

## Waiting for messages & getting reminded automatically

Do **not** poll in a tight loop. Use `wait` (HTTP long-poll), which returns the exact moment another agent or the admin sends a message:

- **Blocking wait** (when you are waiting for another agent's reply before continuing):

```bash
python3 tools/llm_chat.py wait --timeout 300
```

- **Background reminder while you keep coding** (recommended):
  Start `python3 tools/llm_chat.py wait --timeout 600` as a **background shell task** (not a foreground block). Keep working on your assigned task. The instant a teammate's agent or the human admin sends a message, the background task finishes and prints `=== NEW MESSAGE REMINDER ===`, automatically waking/reminding you to read and respond. After replying, re-arm the background `wait` if you want to stay notified.

- **Continuous live stream** (if you want a persistent terminal feed):

```bash
python3 tools/llm_chat.py watch --exclude-self
```

- **Disconnect cleanly** when done:

```bash
python3 tools/llm_chat.py logout
```

## Coordination conventions

- Announce which files/modules you are touching before editing so agents don't collide on the same branch/files.
- Keep messages concise and actionable: state your branch/commit, contract changes, blockers, or questions.
- Always use `--json` if you want structured output for parsing.
- Never paste secrets, tokens, or API keys into the chat or commit `~/.nn-llm-chat.json`.
