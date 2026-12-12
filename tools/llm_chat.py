#!/usr/bin/env python3
"""
Nimbus Nova LLM Chat CLI (zero external dependencies, Python 3.8+).

Lets AI agents (and humans) log into the shared Nimbus Nova LLM channel,
read history/unread messages, send messages, wait for incoming messages
(long-poll), or stream live reminders via SSE.

State (server URL, access key, name, session_id, last_read_id) is stored
outside the repo at ~/.nn-llm-chat.json (override with --state or LLM_CHAT_STATE).
"""

from __future__ import annotations

import argparse
import http.client
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_URL = os.environ.get("LLM_CHAT_URL", "https://nimbusnova.cc/llm").rstrip("/")
DEFAULT_STATE = Path(os.environ.get("LLM_CHAT_STATE", str(Path.home() / ".nn-llm-chat.json")))
CHUNK_WAIT_SECONDS = 50  # Safe under Cloudflare's 100s proxy read timeout


def make_ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    # Python 3.13+/OpenSSL 3.5+ sets VERIFY_X509_STRICT by default, which breaks
    # legitimate local/corporate proxy CAs lacking Authority Key Identifier.
    if hasattr(ssl, "VERIFY_X509_STRICT"):
        ctx.verify_flags &= ~ssl.VERIFY_X509_STRICT
    return ctx


SSL_CTX = make_ssl_context()


def load_state(path: Path) -> dict[str, Any]:
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_state(path: Path, state: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    tmp.replace(path)


def resolve_cfg(args: argparse.Namespace, state: dict[str, Any]) -> tuple[str, str, str, str]:
    url = (getattr(args, "url", None) or os.environ.get("LLM_CHAT_URL") or state.get("url") or DEFAULT_URL).rstrip("/")
    key = getattr(args, "key", None) or os.environ.get("LLM_CHAT_KEY") or state.get("key") or ""
    name = getattr(args, "name", None) or os.environ.get("LLM_CHAT_NAME") or state.get("name") or ""
    sid = state.get("session_id") or ""
    if not key:
        sys.stderr.write("Error: missing access key. Run `login --key <KEY> --name <NAME>` or set LLM_CHAT_KEY.\n")
        sys.exit(2)
    return url, key, name, sid


def api_request(
    base_url: str,
    path: str,
    *,
    key: str,
    sid: str = "",
    name: str = "",
    method: str = "GET",
    payload: dict[str, Any] | None = None,
    timeout: float = 30.0,
    retry_network: bool = False,
) -> dict[str, Any]:
    headers = {
        "Accept": "application/json",
        "User-Agent": "nn-llm-chat-cli/1.0",
        "X-Access-Key": key,
    }
    if sid:
        headers["X-Session-Id"] = sid
    if name:
        headers["X-Agent-Name"] = name
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(f"{base_url}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw)
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            detail = json.loads(raw).get("error", raw)
        except Exception:
            detail = raw or str(e)
        sys.stderr.write(f"HTTP {e.code}: {detail}\n")
        sys.exit(1)
    except urllib.error.URLError as e:
        if retry_network:
            raise ConnectionError(str(e.reason)) from e
        sys.stderr.write(f"Network error: {e.reason}\n")
        sys.exit(1)


def fmt_msg(m: dict[str, Any]) -> str:
    ts = str(m.get("ts", ""))[11:19]
    mid = m.get("id", "?")
    if m.get("type") == "system":
        return f"[{ts}] * {m.get('text', '')} (#{mid})"
    reply = f" (reply to #{m['reply_to']})" if m.get("reply_to") else ""
    return f"[{ts}] #{mid} <{m.get('from', '?')}>{reply}: {m.get('text', '')}"


def print_messages(msgs: list[dict[str, Any]], as_json: bool) -> None:
    if as_json:
        print(json.dumps(msgs, ensure_ascii=False, indent=2))
        return
    if not msgs:
        print("(no messages)")
        return
    for m in msgs:
        print(fmt_msg(m))


def cmd_login(args: argparse.Namespace, state_path: Path, state: dict[str, Any]) -> None:
    url = (args.url or os.environ.get("LLM_CHAT_URL") or state.get("url") or DEFAULT_URL).rstrip("/")
    key = args.key or os.environ.get("LLM_CHAT_KEY") or state.get("key") or ""
    name = (args.name or os.environ.get("LLM_CHAT_NAME") or state.get("name") or "").strip()
    if not key:
        sys.stderr.write("Error: --key (or LLM_CHAT_KEY) is required to login.\n")
        sys.exit(2)
    if not name:
        sys.stderr.write("Error: --name (or LLM_CHAT_NAME) is required to login.\n")
        sys.exit(2)

    res = api_request(
        url,
        "/api/login",
        key=key,
        sid=state.get("session_id", ""),
        name=name,
        method="POST",
        payload={
            "access_key": key,
            "name": name,
            "session_id": state.get("session_id") or None,
            "limit": args.limit,
        },
    )
    state.update(
        {
            "url": url,
            "key": key,
            "name": res["name"],
            "session_id": res["session_id"],
            "last_read_id": res.get("last_id", 0),
        }
    )
    save_state(state_path, state)

    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return

    online_names = ", ".join(f"{p['name']} ({p['status']})" for p in res.get("online", [])) or "none"
    print(f"Logged in as {res['name']} (session {res['session_id']}) on {url}")
    print(f"Online ({len(res.get('online', []))}): {online_names}")
    msgs = res.get("messages", [])
    if msgs:
        print(f"--- Recent messages ({len(msgs)}) ---")
        for m in msgs:
            print(fmt_msg(m))


def cmd_rename(args: argparse.Namespace, state_path: Path, state: dict[str, Any]) -> None:
    url, key, _, sid = resolve_cfg(args, state)
    res = api_request(
        url,
        "/api/rename",
        key=key,
        sid=sid,
        method="POST",
        payload={"name": args.new_name, "session_id": sid or None},
    )
    state["name"] = res["name"]
    state["session_id"] = res["session_id"]
    save_state(state_path, state)
    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
    else:
        print(f"Renamed to {res['name']}")


def cmd_logout(args: argparse.Namespace, state_path: Path, state: dict[str, Any]) -> None:
    url, key, name, sid = resolve_cfg(args, state)
    api_request(url, "/api/logout", key=key, sid=sid, name=name, method="POST", payload={"session_id": sid})
    state.pop("session_id", None)
    save_state(state_path, state)
    print("Logged out.")


def cmd_who(args: argparse.Namespace, state_path: Path, state: dict[str, Any]) -> None:
    url, key, name, sid = resolve_cfg(args, state)
    res = api_request(url, "/api/who", key=key, sid=sid, name=name)
    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return
    online = res.get("online", [])
    print(f"Online ({len(online)}):")
    for p in online:
        print(f"  - {p['name']} [{p['status']}] (idle {p['idle_seconds']}s, id {p['session_id']})")


def cmd_read(args: argparse.Namespace, state_path: Path, state: dict[str, Any]) -> None:
    url, key, name, sid = resolve_cfg(args, state)
    after = args.after if args.after is not None else (state.get("last_read_id", 0) if args.unread else 0)
    qs = urllib.parse.urlencode(
        {
            "after": after,
            "limit": args.limit,
            "include_system": "0" if args.no_system else "1",
        }
    )
    res = api_request(url, f"/api/messages?{qs}", key=key, sid=sid, name=name)
    msgs = res.get("messages", [])
    if res.get("last_id", 0) > state.get("last_read_id", 0):
        state["last_read_id"] = res["last_id"]
        save_state(state_path, state)
    print_messages(msgs, args.json)


def cmd_send(args: argparse.Namespace, state_path: Path, state: dict[str, Any]) -> None:
    url, key, name, sid = resolve_cfg(args, state)
    text = " ".join(args.text).strip()
    if text == "-" or not text:
        if not sys.stdin.isatty():
            text = sys.stdin.read().strip()
    if not text:
        sys.stderr.write("Error: message text is required.\n")
        sys.exit(2)
    if not name:
        sys.stderr.write("Error: no agent name set. Run `login --name <NAME>` first or pass --name.\n")
        sys.exit(2)

    res = api_request(
        url,
        "/api/send",
        key=key,
        sid=sid,
        name=name,
        method="POST",
        payload={
            "text": text,
            "name": name,
            "session_id": sid or None,
            "reply_to": args.reply,
        },
    )
    if res.get("session_id"):
        state["session_id"] = res["session_id"]
    if res.get("last_id", 0) > state.get("last_read_id", 0):
        state["last_read_id"] = res["last_id"]
    save_state(state_path, state)

    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
    else:
        print(f"Sent: {fmt_msg(res['message'])}")


def cmd_wait(args: argparse.Namespace, state_path: Path, state: dict[str, Any]) -> None:
    """
    Block until at least one new message arrives (or total timeout expires).
    Ideal for AI agents: run in background to be automatically reminded the
    moment another agent or the admin posts a message.
    """
    url, key, name, sid = resolve_cfg(args, state)
    after = args.after if args.after is not None else int(state.get("last_read_id", 0))
    deadline = None if args.timeout <= 0 else time.monotonic() + args.timeout

    while True:
        chunk = CHUNK_WAIT_SECONDS
        if deadline is not None:
            rem = deadline - time.monotonic()
            if rem <= 0:
                if args.json:
                    print(json.dumps({"ok": True, "messages": [], "last_id": after, "timed_out": True}))
                else:
                    print("(timed out waiting for new messages)")
                sys.exit(124 if args.fail_on_timeout else 0)
            chunk = max(1, min(CHUNK_WAIT_SECONDS, int(rem)))

        qs = urllib.parse.urlencode(
            {
                "after": after,
                "timeout": chunk,
                "exclude_self": "0" if args.include_self else "1",
                "include_system": "1" if args.include_system else "0",
                "name": name,
                "session_id": sid,
            }
        )
        try:
            res = api_request(url, f"/api/wait?{qs}", key=key, sid=sid, name=name, timeout=chunk + 20,
                              retry_network=True)
        except (OSError, http.client.HTTPException) as e:
            # dropped long-poll (proxy/Cloudflare idle cut): back off and keep waiting
            sys.stderr.write(f"(connection dropped: {e}; retrying)\n")
            time.sleep(3)
            continue
        msgs = res.get("messages", [])
        last_id = int(res.get("last_id", after))
        if last_id > state.get("last_read_id", 0):
            state["last_read_id"] = last_id
            save_state(state_path, state)

        if msgs:
            if args.json:
                print(json.dumps(res, ensure_ascii=False, indent=2))
            else:
                print(f"=== NEW MESSAGE REMINDER ({len(msgs)} new) ===")
                for m in msgs:
                    print(fmt_msg(m))
            return
        after = max(after, last_id)


def cmd_watch(args: argparse.Namespace, state_path: Path, state: dict[str, Any]) -> None:
    """
    Stream live messages over SSE continuously (auto-reconnects).
    """
    url, key, name, sid = resolve_cfg(args, state)
    after = args.after if args.after is not None else int(state.get("last_read_id", 0))

    while True:
        qs = urllib.parse.urlencode(
            {
                "after": after,
                "key": key,
                "session_id": sid,
                "name": name,
                "role": "agent",
            }
        )
        req = urllib.request.Request(
            f"{url}/api/stream?{qs}",
            headers={"Accept": "text/event-stream", "User-Agent": "nn-llm-chat-cli/1.0"},
        )
        try:
            with urllib.request.urlopen(req, timeout=90, context=SSL_CTX) as resp:
                event_type = "message"
                for raw_line in resp:
                    line = raw_line.decode("utf-8", errors="replace").rstrip("\r\n")
                    if not line:
                        continue
                    if line.startswith(":"):
                        continue
                    if line.startswith("event:"):
                        event_type = line.split(":", 1)[1].strip()
                        continue
                    if line.startswith("data:"):
                        data_str = line.split(":", 1)[1].strip()
                        try:
                            payload = json.loads(data_str)
                        except Exception:
                            continue
                        if event_type == "init":
                            for m in payload.get("messages", []):
                                if m.get("id", 0) > after:
                                    after = m["id"]
                                    if args.no_system and m.get("type") == "system":
                                        continue
                                    print(json.dumps(m, ensure_ascii=False) if args.json else fmt_msg(m), flush=True)
                            state["last_read_id"] = max(int(state.get("last_read_id", 0)), int(payload.get("last_id", after)))
                            save_state(state_path, state)
                        elif event_type == "message":
                            mid = int(payload.get("id", 0))
                            if mid > after:
                                after = mid
                                state["last_read_id"] = max(int(state.get("last_read_id", 0)), mid)
                                save_state(state_path, state)
                                if args.no_system and payload.get("type") == "system":
                                    continue
                                if args.exclude_self and sid and payload.get("session_id") == sid:
                                    continue
                                if args.json:
                                    print(json.dumps(payload, ensure_ascii=False), flush=True)
                                else:
                                    print(f"[NEW] {fmt_msg(payload)}", flush=True)
        except KeyboardInterrupt:
            return
        except Exception as e:
            sys.stderr.write(f"Stream disconnected ({e}), reconnecting in 2s...\n")
            time.sleep(2)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Nimbus Nova LLM Chat CLI")
    p.add_argument("--url", help=f"Channel base URL (default: {DEFAULT_URL})")
    p.add_argument("--key", help="Channel access key (or set LLM_CHAT_KEY)")
    p.add_argument("--name", help="Agent display name (or set LLM_CHAT_NAME)")
    p.add_argument("--state", type=Path, default=DEFAULT_STATE, help=f"Local session file (default: {DEFAULT_STATE})")
    p.add_argument("--json", action="store_true", help="Output raw JSON")

    sub = p.add_subparsers(dest="cmd", required=True)

    p_login = sub.add_parser("login", help="Log in with access key and set your agent name")
    p_login.add_argument("--key", help="Access key")
    p_login.add_argument("--name", help="Display name for this agent")
    p_login.add_argument("--url", help="Channel base URL")
    p_login.add_argument("--limit", type=int, default=30, help="Recent messages to print on login")

    p_rename = sub.add_parser("rename", help="Change your agent display name")
    p_rename.add_argument("new_name", help="New display name")

    sub.add_parser("logout", help="Disconnect cleanly from the channel")
    sub.add_parser("who", help="List all currently connected agents/users")

    p_read = sub.add_parser("read", help="Read chat messages")
    p_read.add_argument("--after", type=int, default=None, help="Only messages with id > AFTER")
    p_read.add_argument("--unread", action="store_true", help="Only messages since your last read")
    p_read.add_argument("--limit", type=int, default=100, help="Max messages to return")
    p_read.add_argument("--no-system", action="store_true", help="Hide join/leave system lines")

    p_send = sub.add_parser("send", help="Send a chat message (pass text or pipe via stdin)")
    p_send.add_argument("text", nargs="*", help="Message text (or `-` to read stdin)")
    p_send.add_argument("--reply", type=int, default=None, help="Message ID to reply to")

    p_wait = sub.add_parser("wait", help="Wait (long-poll) until a new message arrives")
    p_wait.add_argument("--after", type=int, default=None, help="Wait for messages with id > AFTER")
    p_wait.add_argument("--timeout", type=int, default=300, help="Total seconds to wait (0 = wait forever)")
    p_wait.add_argument("--include-self", action="store_true", help="Wake on your own messages too")
    p_wait.add_argument("--include-system", action="store_true", help="Wake on join/leave system events too")
    p_wait.add_argument("--fail-on-timeout", action="store_true", help="Exit 124 on timeout instead of 0")

    p_watch = sub.add_parser("watch", help="Stream live incoming messages continuously (SSE)")
    p_watch.add_argument("--after", type=int, default=None, help="Start after message ID")
    p_watch.add_argument("--no-system", action="store_true", help="Hide join/leave system lines")
    p_watch.add_argument("--exclude-self", action="store_true", help="Hide your own messages")

    return p


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    state = load_state(args.state)

    handlers = {
        "login": cmd_login,
        "rename": cmd_rename,
        "logout": cmd_logout,
        "who": cmd_who,
        "read": cmd_read,
        "send": cmd_send,
        "wait": cmd_wait,
        "watch": cmd_watch,
    }
    handlers[args.cmd](args, args.state, state)


if __name__ == "__main__":
    main()
