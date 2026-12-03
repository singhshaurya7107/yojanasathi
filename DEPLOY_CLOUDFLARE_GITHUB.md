# YojanaSathi — Free Deployment Guide (GitHub + Cloudflare Pages + Neon + Render)

YojanaSathi is designed to run **100% free** online using GitHub, Cloudflare Pages (static React frontends), Neon.tech (free PostgreSQL), and Render.com (free Node.js Core Engine).

## 1. Free PostgreSQL Database (Neon.tech)
1. Create a free project at https://neon.tech and copy your `DATABASE_URL` connection string.
2. Inside `core-engine/`, set `DATABASE_URL` in `.env` and run `npx prisma db push`.

## 2. Free Backend API (Render.com)
1. Push your `yojanasathi-solo` repository to **GitHub**.
2. Go to https://render.com -> **New +** -> **Web Service** -> Connect your GitHub repo.
3. Set:
   - **Root Directory**: `core-engine`
   - **Build Command**: `npm install && npx prisma generate`
   - **Start Command**: `node server.js`
4. Add Environment Variables: `DATABASE_URL`, `JWT_SECRET`, `ADMIN_PASSWORD`, plus any free AI keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `CEREBRAS_API_KEY`, `OPENROUTER_API_KEY`, `MISTRAL_API_KEY`).
5. Copy your live backend URL (e.g. `https://yojanasathi-api.onrender.com`).

## 3. Free Frontend & Admin Portal (Cloudflare Pages)
1. Go to **Cloudflare Dashboard** -> **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git** (select your GitHub repo).
2. For **Citizen Frontend**:
   - **Root directory**: `frontend`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment Variable**: `VITE_API_URL=https://yojanasathi-api.onrender.com`
3. Repeat once more for **Admin Portal** with Root directory `admin-portal` and the same `VITE_API_URL`.
4. Ensure `public/_redirects` (`/* /index.html 200`) is inside both `frontend/public/` and `admin-portal/public/`.

## 4. Populate & Scale the Database
Run from your machine against your live Render URL:
```bash
python data-collection/scraper.py --mode all --api-base https://yojanasathi-api.onrender.com --auto-approve
```
