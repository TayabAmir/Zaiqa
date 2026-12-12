# Deploy Zaiqa on Oracle Cloud (Always Free)

Result: Zaiqa at `https://<your-ip>.sslip.io`, with HTTPS, running 24/7 on a free VM.
Steps 1–3 happen in Oracle's website (only you can do them); steps 4–6 are three commands.

## 1. Create the account
Sign up at https://signup.cloud.oracle.com. A card is needed to verify you; Always Free resources are never charged.
Pick a **home region** close to Pakistan with free Arm capacity (e.g. Mumbai, Hyderabad, Dubai, Jeddah). It can't be changed later.

## 2. Create the VM
Menu → Compute → Instances → **Create instance**:
- **Image:** Canonical Ubuntu 24.04
- **Shape:** Change shape → Ampere → `VM.Standard.A1.Flex`, **2 OCPUs, 12 GB memory** (the Always Free limit)
- **Networking:** keep the default new VCN and public subnet, with *Assign a public IPv4 address* on
- **SSH keys:** *Save private key*, then on your Mac: `mv ~/Downloads/ssh-key-*.key ~/.ssh/oracle-zaiqa.key && chmod 600 ~/.ssh/oracle-zaiqa.key`
- Create. If it says **"Out of capacity"**, try another availability domain, or retry later; free Arm capacity comes and goes.

Copy the instance's **Public IP address** when it's running.

## 3. Open ports 80 and 443
Instance page → Subnet link → **Security** (or Security Lists) → Default Security List → **Add Ingress Rules**:
- Source CIDR `0.0.0.0/0`, IP protocol TCP, destination port range `80,443`

## 4. Set up the server (once)
```bash
scp -i ~/.ssh/oracle-zaiqa.key deploy/server-setup.sh ubuntu@<public-ip>:
ssh -i ~/.ssh/oracle-zaiqa.key ubuntu@<public-ip> "bash server-setup.sh"
```

## 5. Deploy (and every time you change something)
```bash
bash deploy/deploy.sh ubuntu@<public-ip> ~/.ssh/oracle-zaiqa.key
```
This copies the code, your `.env` and the cached data, then builds and starts everything. It prints the live URL.
Promo redemptions on the server (`data/zaiqa.db`) are kept across redeploys.

## 6. Check it
Open `https://<ip-with-dashes>.sslip.io`. The first visit can take a minute while the HTTPS certificate is issued.

## Handy commands (on the server, in `~/zaiqa`)
- Logs: `docker compose -f docker-compose.prod.yml logs -f backend`
- Restart: `DOMAIN=<ip-with-dashes>.sslip.io docker compose -f docker-compose.prod.yml restart`
- Change promo codes: edit `PROMO_CODES` in `.env` on your Mac, then deploy again.

## Notes
- **Own domain:** point an A record at the IP and deploy with `DOMAIN=zaiqa.example.com bash deploy/deploy.sh …`.
- **Idle reclaim:** Oracle may reclaim Always Free VMs that stay almost completely idle for 7 days; normal visitor traffic prevents it.
- **Security:** only ports 22, 80 and 443 are open; the backend is never exposed directly. Visitor API keys are never stored on the server.
