# Deploy QuantAlpha Trading Bot Online

## Overview

You have **two deployment options**:

### Option 1: All-in-One on Render.com ⭐ EASIEST
Deploy both frontend and backend together as a single service on Render.com's free tier.

**Pros**: Simple, one service, free, automatic HTTPS
**Cons**: Free tier sleeps after 15 mins of inactivity

---

### Option 2: Split - Netlify (Frontend) + Render (Backend)
Host frontend on Netlify, backend on Render.

**Pros**: Both free, static hosting on Netlify is always awake, backend can sleep
**Cons**: Slightly more complex configuration

---

## Option 1: Deploy to Render.com (All-in-One)

### Step 1: Create GitHub Repository

```bash
cd C:\Users\r_mis\trading_bot\webapp
git init
git add .
git commit -m "Initial commit - QuantAlpha Web App"
```

Then create a new repository on GitHub and push:

```bash
git remote add origin https://github.com/YOUR_USERNAME/quantalpha-web.git
git branch -M main
git push -u origin main
```

### Step 2: Deploy on Render

1. Go to [render.com](https://render.com) and sign up (GitHub login works)
2. Click **"New +"** → **"Web Service"**
3. Connect your GitHub repository
4. Fill in:
   - **Name**: `quantalpha-trading` (or your preferred name)
   - **Environment**: `Python 3`
   - **Build Command**: `python -m pip install --upgrade pip && pip install -r requirements.txt`
   - **Start Command**: `python unified_server.py`
   - **Plan**: Free
5. Click **"Create Web Service"**

Render will build and deploy automatically. It usually takes 5-10 minutes the first time.

### Step 3: Access Your App

Once deployed, you'll get a URL like:
```
https://quantalpha-trading.onrender.com
```

Open that URL in your browser! 🎉

---

## Option 2: Split Deployment (Netlify + Render)

### Part A: Deploy Backend to Render

1. On Render dashboard, click **"New +"** → **"Web Service"**
2. Connect to a **new** GitHub repo that contains only `backend/` folder OR the whole project
3. Fill in:
   - **Name**: `quantalpha-backend`
   - **Environment**: `Python 3`
   - **Build Command**: `python -m pip install --upgrade pip && pip install -r requirements.txt`
   - **Start Command**: `python backend/main.py`
   - **Plan**: Free
4. Add environment variable:
   - Key: `PORT`, Value: `8000`
5. Deploy

Wait for deployment and copy your backend URL, e.g.:
```
https://quantalpha-backend.onrender.com
```

### Part B: Deploy Frontend to Netlify

1. Create a **separate** GitHub repo for just the frontend (or use the same repo with separate branches)

   Quick way: Copy `frontend/` folder to a new directory:

   ```bash
   mkdir quantalpha-frontend
   cp -r trading_bot/webapp/frontend/* quantalpha-frontend/
   cd quantalpha-frontend
   git init
   git add .
   git commit -m "Frontend for QuantAlpha"
   ```

2. Create new repo on GitHub for frontend, push:

   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/quantalpha-frontend.git
   git branch -M main
   git push -u origin main
   ```

3. Go to [netlify.com](https://netlify.com) and sign up
4. Click **"Add new site"** → **"Import an existing project"**
5. Choose **GitHub** and connect your `quantalpha-frontend` repo
6. Configure:
   - **Build command**: leave blank (static site)
   - **Publish directory**: `.` (root)
   - **Build plugin**: don't install any
7. Click **"Deploy site"**

Netlify will deploy instantly and give you a URL like:
```
https://quantalpha-frontend.netlify.app
```

### Part C: Connect Frontend to Backend

**Important**: The frontend makes API calls to `/api/backtests`. We need to tell it where your backend is.

1. Get your backend URL from Render: `https://quantalpha-backend.onrender.com`
2. In your frontend repository, edit `app.js`:

   Find this line (around line 520):
   ```javascript
   const response = await fetch('/api/backtests?limit=20');
   ```

   Change to:
   ```javascript
   const API_BASE = 'https://quantalpha-backend.onrender.com';
   const response = await fetch(`${API_BASE}/api/backtests?limit=20`);
   ```

   And also update these points:
   - Line 527: `fetch('/api/backtests?limit=20')` → `fetch(API_BASE + '/api/backtests?limit=20')`
   - Line 567: ``fetch(`/api/backtests/${taskId}`)`` → ``fetch(`${API_BASE}/api/backtests/${taskId}`)``
   - Line 597 (or where compare is): Update the compare endpoint too

   Actually, easiest is to define `API_BASE` at the top of file and use it consistently.

3. Commit and push the change to Netlify

### Part D: Handle CORS

Your backend already has CORS enabled (`allow_origins=["*"]`), so it will accept requests from Netlify. No changes needed!

### Part E: WebSocket URL

Update the WebSocket connection in `app.js` (around line 390):

```javascript
const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
const host = window.location.host;  // This would be Netlify
// Change to use backend:
const wsUrl = `${protocol}//quantalpha-backend.onrender.com/ws/backtest/${currentTaskId}`;
ws = new WebSocket(wsUrl);
```

---

## Option 3: Netlify Functions (Advanced)

If you want everything on Netlify, you can convert the backend to Netlify Functions, but this requires significant changes as FastAPI doesn't directly work with Netlify's serverless functions. Not recommended unless you're experienced.

---

## Testing Your Deployment

1. **Check backend**: `https://your-backend.onrender.com/` should return:
   ```json
   {"status":"ok","service":"QuantAlpha Web API"}
   ```

2. **Open frontend**: `https://your-frontend.netlify.app/`

3. **Run a backtest**:
   - Fill in the form
   - Click "Run Backtest"
   - Watch progress

4. **Expected result**:
   - Progress bar updates in real-time
   - Charts appear after completion
   - Results saved to database

## Troubleshooting

### Backend returns 502/504
- Render free tier sleeps after inactivity. First request may take 30-60s to wake up.
- Check Render logs for errors (missing dependencies, import errors)

### CORS errors
- Backend has `allow_origins=["*"]`. If still getting CORS, check that the request is to the correct backend URL.
- For production, you should restrict `allow_origins` to your Netlify domain.

### WebSocket not connecting
- Ensure WebSocket URL is correct (wss:// for HTTPS)
- Check if backend is running on correct port (8000)
- Netlify proxy may not support WebSocket. In split deployment, connect directly to backend.

### Static files not loading
- Check that `frontend/` folder structure is correct in the deployment
- For netlify.toml redirects, ensure they're correct

### Database errors
- SQLite file path: `data/backtest_results.db` must be writable
- Render provides temporary storage (ephemeral). Data will be lost on redeploy. For persistence, use PostgreSQL (Render has free tier).

---

## Production Recommendations

1. **Use PostgreSQL** instead of SQLite for persistence:
   - Add Neon or Supabase free tier
   - Replace SQLite with asyncpg/psycopg2
   - Update connection strings via environment variables

2. **Add authentication**:
   - Netlify Identity or Auth0
   - Simple API key header validation in FastAPI

3. **Environment variables** for secrets:
   ```bash
   # In Render dashboard → Environment
   NEWS_API_KEY=your_key_here
   ```

4. **Enable logging**:
   ```bash
   # In Render: Add environment variable
   LOG_LEVEL=INFO
   ```

5. **Custom domain**:
   - Render: Add custom domain in dashboard
   - Netlify: Add custom domain in Site settings

6. **HT enforced**:
   - Both services provide automatic HTTPS

---

## Cost

Both Render and Netlify have generous free tiers:
- **Render**: 750 hours/month (enough for 24/7 if you use 2 services rotating)
- **Netlify**: 100GB bandwidth/month, unlimited sites

Free tier limitations:
- Render: Services sleep after 15 min of inactivity (first wake is slow)
- Netlify: Build minutes limited, but static hosting is unlimited

---

## Quick Reference URLs

- GitHub: Create repos for frontend and/or backend
- Render: https://render.com/dashboard
- Netlify: https://app.netlify.com

---

**Questions?** Check logs in Render/Netlify dashboards. They show real-time logs as requests come in.
