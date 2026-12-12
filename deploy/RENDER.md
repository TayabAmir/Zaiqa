# Deploy on Render (free)

One free Render web service runs everything: the root [`Dockerfile`](../Dockerfile) builds the React app and FastAPI serves both the UI and `/api`. [`render.yaml`](../render.yaml) describes the service.

## What the free plan means
- 512 MB memory and 0.1 CPU. A live search peaks around 130 MB in testing.
- It sleeps after 15 minutes without visitors. The first visit after that wakes it, which takes about 1.5 minutes.
- The disk is wiped on every sleep, restart and deploy. Run history, the response cache and promo-code usage start fresh each time. The per-code cap in `PROMO_CODES` limits spending between restarts.

## Steps
1. Push this repo to GitHub, with `Dockerfile` and `render.yaml` in the root.
2. Sign up at https://render.com with GitHub. No card is needed.
3. Go to **New → Blueprint**, pick this repository and the branch to deploy, then click **Apply**.
4. Render asks for the secret values:
   - `OLOSTEP_API_KEY`, `GEMINI_API_KEY`: the server keys, used only for promo-code runs.
   - `PROMO_CODES`: for example `ZAIQA-XXXXXX:5:50`, meaning 5 runs per visitor and 50 in total.
   - `PROMO_SALT` is generated automatically. `ACCESS_GATE=on` is set already.
5. The first build takes about 5 minutes. The site is then live at `https://zaiqa-XXXX.onrender.com`.
6. Every push to that branch redeploys automatically.

Other hosts (any VM with Docker): see [DEPLOY.md](DEPLOY.md).
