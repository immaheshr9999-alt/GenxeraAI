# Hosting S.N.R.S. GENXERAAI on the Web

## Option 1: Deploy via GitHub + Vercel

1. Push this repository to GitHub (`.env` and `data/db.json` are excluded automatically by `.gitignore`).
2. Log in to **Vercel** (`https://vercel.com`) -> **Add New -> Project** and import your GitHub repository.
3. Keep Framework Preset as **Other** (root directory `./`). `vercel.json` automatically routes `/api/*` through `api/index.js`.
4. In Vercel **Project Settings -> Environment Variables**, add:
   - `ADMIN_EMAIL` = `genxeraai@gmail.com`
   - `ADMIN_PASSWORD` = *(your administrator password)*
   - `JWT_SECRET` = *(a random 32+ character string)*
5. Click **Deploy**, then add `www.genxeraai.com` in **Project Settings -> Domains**.

> **Important Storage Note on Vercel:** Vercel serverless functions use an ephemeral `/tmp` filesystem, so `db.json` changes in `/tmp/snrs-data` reset on cold starts/redeploys. For permanent database persistence across serverless invocations, connect an external database (e.g., MySQL with `spring-boot-backend/` or Postgres/Supabase) or use **Option 2 (Render with Persistent Disk)**.

## Option 2: Permanent Hosting with Persistent Disk on Render

1. Push this repository to GitHub.
2. In **Render** (`https://dashboard.render.com`) -> **New + -> Blueprint**, select your GitHub repo (`render.yaml` mounts a 1 GB persistent disk at `/var/data`).
3. Enter your private `ADMIN_PASSWORD` when prompted.
4. Add `www.genxeraai.com` under **Settings -> Custom Domains**.

## Option 3: Docker / VPS Hosting

```bash
docker build -t snrs-genxeraai-portal .
docker run -d -p 8123:8123 \
  -v genxeraai_data:/var/data \
  -e NODE_ENV=production \
  -e ADMIN_EMAIL=genxeraai@gmail.com \
  -e ADMIN_PASSWORD="<set-strong-password>" \
  -e JWT_SECRET="<set-32-plus-char-secret>" \
  snrs-genxeraai-portal
```
