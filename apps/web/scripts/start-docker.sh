#!/bin/bash
set -euo pipefail
export PATH="/Applications/Docker.app/Contents/Resources/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
DIR="/Users/brianhannan/Documents/SponsorMyDiscGolf/SponsorMyDiscGolf"
SOCK="${HOME}/.docker/run/docker.sock"

if ! curl -sf --max-time 2 --unix-socket "$SOCK" http://localhost/_ping 2>/dev/null | grep -q OK; then
  open -g -a Docker >/dev/null 2>&1 || true
fi

ready=0
for _ in $(seq 1 90); do
  if curl -sf --max-time 2 --unix-socket "$SOCK" http://localhost/_ping 2>/dev/null | grep -q OK; then
    ready=1
    break
  fi
  sleep 2
done

if [ "$ready" -ne 1 ]; then
  echo "Docker Desktop did not become ready" >&2
  exit 1
fi

cd "$DIR"
docker compose up -d
