"""Run Repertus locally, with disposable data and automatic sign-in for judging."""

import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
SITE = "http://localhost:3186"
API = "http://127.0.0.1:8186/api/v1"
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def prepare():
    for tool in ("go", "node", "npm"):
        if not shutil.which(tool):
            raise SystemExit(f"Install {tool} first (see README.md).")
    for port in (3186, 8186):
        with socket.socket() as sock:
            if os.name != "nt":
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind(("127.0.0.1", port))
            except OSError:
                raise SystemExit(f"Port {port} is busy. Stop the old demo first.") from None

    python = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not python.exists():
        if shutil.which("uv"):
            subprocess.run(["uv", "venv", "--python", "3.12", ".venv"], cwd=ROOT, check=True)
        else:
            subprocess.run([sys.executable, "-m", "venv", ".venv"], cwd=ROOT, check=True)
    if subprocess.run([python, "-c", "import pdfplumber, rapidfuzz"], stderr=subprocess.DEVNULL).returncode:
        pip = ["uv", "pip", "install", "--python", python] if shutil.which("uv") else [python, "-m", "pip", "install"]
        subprocess.run([*pip, "-e", ".[dev]"], cwd=ROOT, check=True)

    next_cli = WEB / "node_modules/next/dist/bin/next"
    installed = WEB / "node_modules/.package-lock.json"
    if not next_cli.exists() or not installed.exists() or installed.stat().st_mtime < (WEB / "package-lock.json").stat().st_mtime:
        subprocess.run([shutil.which("npm"), "ci", "--no-audit", "--no-fund"], cwd=WEB, check=True)
    return python, next_cli


def request(path, body=None, token=""):
    headers = {}
    if token:
        headers["Authorization"] = "Bearer " + token
    if isinstance(body, Path):
        boundary = secrets.token_hex(16)
        headers["Content-Type"] = "multipart/form-data; boundary=" + boundary
        body = (
            f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{body.name}"\r\n'
            'Content-Type: application/pdf\r\n\r\n'
        ).encode() + body.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    elif body is not None:
        body = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    with HTTP.open(urllib.request.Request(API + path, body, headers), timeout=30) as response:
        return json.load(response)


def populate(password):
    token = request("/auth/login", {"email": "editura@regasit.local", "password": password})["token"]

    def api(path, body=None):
        return request(path, body, token)

    def complete(path, body, expected):
        item = api(path, body)
        deadline = time.monotonic() + 180
        while item["status"] in ("parsing", "running") and time.monotonic() < deadline:
            time.sleep(0.35)
            item = api(f"{path}/{item['id']}")
        if item["status"] != expected:
            raise SystemExit(f"{path} ended in {item['status']}: {item.get('error')}")

    for name in ("2026-004", "2026-003", "2024-353"):
        print(f"Importing sample {name}…", flush=True)
        complete("/sources", ROOT / "data/samples/ucmr-ada" / (name + ".pdf"), "parsed")
    complete("/runs", {}, "done")

    # Simulate one review in the temporary demo DB so the document and
    # songwriter screens have a real example. No submission is made.
    matches = api("/review/queue?status=pending&band=STRONG")["items"]
    if len(matches) < 2:
        raise SystemExit("Expected at least two strong suggestions in the bundled demo.")
    first, example = matches[:2]
    group, work = example["group_id"], example["top"]["work_id"]
    api(f"/review/groups/{group}/decision", {"action": "CONFIRM", "work_id": work})
    claim = api("/claims", {"work_id": work, "group_ids": [group]})
    cid = claim["id"]
    writer = api(f"/claims/{cid}")["work"]["writers"][0]["id"]
    link = api(f"/claims/{cid}/confirmations", {"writer_id": writer})
    api("/support", {"subject": "Exemplu · Importul catalogului",
                     "message": "Pot păstra titlurile alternative în fișierul Excel?"})
    api("/auth/logout", {})
    return {"STUDIO_MATCH": str(first["group_id"]), "STUDIO_CLAIM": str(cid),
            "STUDIO_CONFIRM": link["token"]}


def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def run(data):
    python, next_cli = prepare()
    binary = data / ("repertus.exe" if os.name == "nt" else "repertus")
    subprocess.run(["go", "build", "-o", binary, "./cmd/regasit"], cwd=ROOT / "server", check=True)
    user_pw, admin_pw = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
    env = {k: v for k, v in os.environ.items() if not k.startswith(("REGASIT_", "STUDIO_"))}
    server = dict(env, REGASIT_ROOT=str(ROOT), REGASIT_DATA=str(data), REGASIT_DB=str(data / "demo.db"),
                  REGASIT_PYTHON=str(python), REGASIT_PUBLIC_URL=SITE,
                  REGASIT_CORS=SITE + ",http://127.0.0.1:3186")
    subprocess.run([binary, "seed"], cwd=ROOT, check=True,
                   env=dict(server, REGASIT_SEED_PASSWORD=user_pw, REGASIT_ADMIN_PASSWORD=admin_pw))
    backend = subprocess.Popen([binary, "serve", "-addr", "127.0.0.1:8186"], cwd=ROOT, env=server)
    try:
        for _ in range(100):
            if backend.poll() is not None:
                raise SystemExit("The demo API exited during startup.")
            try:
                if request("/health")["ok"]:
                    break
            except urllib.error.URLError:
                time.sleep(0.1)
        else:
            raise SystemExit("The local API did not become ready.")
        examples = populate(user_pw)
        frontend = dict(env, **examples, NODE_ENV="development", NEXT_PUBLIC_STUDIO_PREVIEW="1",
                        NEXT_PUBLIC_API=API, STUDIO_ADMIN_PASSWORD=admin_pw,
                        STUDIO_USER_PASSWORD=user_pw, NEXT_TELEMETRY_DISABLED="1")
        print(f"\nRepertus · Open {SITE}/demo when Next.js is ready. Ctrl+C to stop.\n", flush=True)
        web = subprocess.Popen(["node", next_cli, "dev", "-H", "127.0.0.1", "-p", "3186"], cwd=WEB, env=frontend)
        try:
            while web.poll() is None and backend.poll() is None:
                time.sleep(0.5)
            if backend.poll() is not None:
                raise SystemExit("Demo API stopped.")
            return web.returncode
        finally:
            stop(web)
    finally:
        stop(backend)


if __name__ == "__main__":
    try:
        with tempfile.TemporaryDirectory(prefix="repertus-") as directory:
            sys.exit(run(Path(directory)))
    except KeyboardInterrupt:
        print("\nDemo stopped.")
