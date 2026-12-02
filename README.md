# Slyce PRO — Official Website & CAD/CAM Simulator

Public website for **Slyce PRO**, including the interactive `<canvas>` Auto-Nesting and CAM Blade Path simulator, WebGL2 showcase, real desktop preview gallery, bilingual interface (**English default** with instant **EN / ES** toggle), and Railway deployment readiness.

## Run Locally

```bash
npm start
```

Opens on `http://localhost:4350` by default (respects `PORT` env var).

## Railway Environment Variables

- `PORT` (automatically injected by Railway)
- `RESEND_API_KEY` — Resend key for trial download links
- `RESEND_FROM` — e.g. `Slyce PRO <downloads@slycepro.com>`
- `DOWNLOAD_LINK_SECRET` — HMAC secret for signed `/descarga` links
- `INTERNAL_LINK_SECRET` — Shared secret with `slyce-cloud` for `/api/internal/license-download-link`
- `WEB_LEAD_SECRET` — Shared secret for forwarding trial requests to `CLOUD_API_ORIGIN`
- `CLOUD_API_ORIGIN` — Slyce Cloud API base URL (`https://slyce-cloud.up.railway.app`)
- `CLOUD_PANEL_URL` — Slyce Cloud Panel URL (`https://slyce-cloud.up.railway.app`)
- `SOFTWARE_DOWNLOAD_URL` — Direct installer URL (defaults to `<origin>/api/installer-pack`)
- `GITHUB_PACK_REPO` — Repository hosting installer release parts (`TCGVash/Webslyce`)
- `DATA_DIR` — Persistent volume directory (defaults to `./data`)
