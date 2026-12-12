#!/usr/bin/env bash
# One-time setup of a fresh Oracle Cloud Ubuntu VM: Docker + open ports 80/443.
# Run on the server:  bash server-setup.sh
set -euo pipefail

if ! command -v docker >/dev/null; then
  echo "Installing Docker…"
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

# Oracle's Ubuntu images block everything but SSH in iptables, on top of the VCN security list.
echo "Opening ports 80 and 443 in the VM firewall…"
for port in 80 443; do
  sudo iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null \
    || sudo iptables -I INPUT 6 -p tcp --dport "$port" -m state --state NEW -j ACCEPT
done
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q iptables-persistent >/dev/null
sudo netfilter-persistent save >/dev/null

mkdir -p ~/zaiqa
echo "Done. Log out and back in once so Docker works without sudo."
