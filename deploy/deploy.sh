#!/usr/bin/env bash
# Copy Zaiqa to the server and (re)start it with HTTPS.
# Run on your Mac from the project folder:
#   bash deploy/deploy.sh ubuntu@<public-ip> [~/.ssh/your-oracle-key]
set -euo pipefail

HOST="${1:?usage: bash deploy/deploy.sh ubuntu@<public-ip> [ssh-key]}"
KEY="${2:-}"
SSH=(ssh -o StrictHostKeyChecking=accept-new ${KEY:+-i "$KEY"})
IP="${HOST#*@}"
DOMAIN="${DOMAIN:-${IP//./-}.sslip.io}"   # free hostname that points at the IP, so HTTPS works without buying a domain

cd "$(dirname "$0")/.."
[ -f .env ] || { echo "No .env here: copy .env.example to .env and fill in your keys first."; exit 1; }

echo "Copying code and cached data to $HOST…"
rsync -az --delete -e "${SSH[*]}" \
  --exclude .git --exclude .venv --exclude node_modules --exclude frontend/dist --exclude __pycache__ \
  --exclude .claude --exclude .DS_Store --exclude 'data/zaiqa.db*' --exclude 'data/last_*.json' \
  --filter 'protect data/zaiqa.db*' \
  ./ "$HOST:zaiqa/"

echo "Building and starting on the server (first time takes a few minutes)…"
"${SSH[@]}" "$HOST" "cd zaiqa && DOMAIN=$DOMAIN docker compose -f docker-compose.prod.yml up -d --build --remove-orphans && docker image prune -f >/dev/null"

echo
echo "Zaiqa is live at: https://$DOMAIN"
echo "(The HTTPS certificate can take a minute to arrive on the first start.)"
