#!/usr/bin/env bash
# Pull origin/main and (re)build + restart Repertus on the VPS. Run as root by
# regasit-deploy.service (started by the push hook) or by hand:
#   FORCE=1 /opt/regasit/src/deploy/deploy.sh
set -euo pipefail
APP=/opt/regasit
export HOME=${HOME:-/root}   # systemd gives none; go and npm need a cache dir
SRC=$APP/src
cd "$SRC"
if [[ "${1:-}" != build ]]; then
  exec 9>/run/regasit-deploy.lock
  flock -n 9 || { echo "deploy already running"; exit 0; }
  git fetch -q origin main
  NEW=$(git rev-parse origin/main)
  CUR=$(cat "$APP/deployed" 2>/dev/null || true)
  if [[ "$NEW" == "$CUR" && "${FORCE:-}" != 1 ]]; then echo "up to date ($NEW)"; exit 0; fi
  git reset -q --hard "$NEW"
  # this file may just have changed: run the build steps from the new copy (lock fd 9 is inherited)
  exec "$SRC/deploy/deploy.sh" build "$NEW"
fi
NEW=$2
echo "deploying $NEW"

# engine (Python)
# uv (static binary in $APP/bin) needs neither python3-venv nor pip
UV=$APP/bin/uv
if [[ ! -x $UV ]]; then
  curl -fsSL https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-unknown-linux-gnu.tar.gz \
    | tar xz -C /tmp && install -m 755 /tmp/uv-x86_64-unknown-linux-gnu/uv "$UV"
fi
[[ -x $APP/venv/bin/python ]] || "$UV" venv -q -p python3 "$APP/venv"
"$UV" pip install -q -p "$APP/venv/bin/python" -e "$SRC"

# API (Go); GOTOOLCHAIN=auto fetches the version go.mod asks for
export PATH=/opt/go1.25/bin:$PATH GOTOOLCHAIN=auto GOFLAGS=-mod=mod GOPATH=/root/go
(cd server && go build -trimpath -ldflags "-s -w -X regasit/server/app.Version=$NEW" -o "$APP/bin/regasit.new" ./cmd/regasit)

# front end (Next.js), only once web/ is on main
if [[ -f web/package.json ]]; then
  (cd web && npm ci --no-audit --no-fund && NEXT_PUBLIC_API=/api/v1 npm run build)
  chown -R regasit:regasit web/.next
fi

install -m 755 "$APP/bin/regasit.new" "$APP/bin/regasit" && rm -f "$APP/bin/regasit.new"
cp deploy/regasit-*.service /etc/systemd/system/
systemctl daemon-reload
# first run: create the demo logins (password from REGASIT_SEED_PASSWORD in /opt/regasit/env)
if [[ ! -f $APP/var/regasit.db ]]; then
  # systemd-run reads the secrets from the env file itself, so they never
  # appear on a command line, in sudo's log or in the journal
  systemd-run --quiet --wait --pipe --collect -p User=regasit -p EnvironmentFile="$APP/env" \
    -p Environment="REGASIT_ROOT=$SRC REGASIT_DATA=$APP/var REGASIT_PYTHON=$APP/venv/bin/python" \
    "$APP/bin/regasit" seed
fi
systemctl restart regasit-api
[[ -f web/package.json ]] && systemctl enable --now regasit-web && systemctl restart regasit-web
echo "$NEW" > "$APP/deployed"
echo "deployed $NEW"
