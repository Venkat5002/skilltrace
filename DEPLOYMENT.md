# Deployment

The website and the API run as one Vercel project, described by `vercel.json`. Both use the same address: paths that
start with `/api` go to FastAPI, and everything else goes to React.

1. **Database:** create a free project at https://neon.com (Singapore) and copy its connection string.
2. **Website and API:** in Vercel, choose **Add New > Project** and import this repository. Add these environment
   variables before deploying:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | The Neon connection string |
   | `SECRET_KEY` | A random key of at least 32 characters |
   | `GEMINI_API_KEY` | A free key from https://aistudio.google.com/apikey |

3. **Deploy.** The build adds demo data if the database is empty. Later pushes to `main` deploy automatically.
4. **Check:** `https://YOUR-APP.vercel.app/api/health` should show `{"status":"ok"}`.

Never put these values in GitHub. If you change one, redeploy for it to take effect.

## Reset the demo data

**This deletes everything in the database it points at.** On your computer, set `DATABASE_URL` in `backend/.env` to the
Neon string, run `python -m app.seed --reset`, then remove that line again.
