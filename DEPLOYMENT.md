# Deployment

Order matters: database, backend, frontend, then tell the backend the frontend's address.

## 1. Database (Neon)

1. Create a project at https://neon.com.
2. Copy its connection string. It starts with `postgresql://`. Treat it like a password.

## 2. Backend (Render)

1. Push this project to GitHub, with `render.yaml` at the top level.
2. In Render, choose **New > Blueprint** and select the repository.
3. Fill in the values it asks for:
   - `DATABASE_URL`: the Neon connection string
   - `GEMINI_API_KEY`: your Gemini key
   - `FRONTEND_ORIGINS`: `http://localhost:5173` for now
4. After it deploys, open `https://YOUR-API.onrender.com/api/health`. It should show `{"status":"ok"}`.

Demo data is added on the first start, because the database is empty.

## 3. Frontend (Vercel)

1. Import the same repository and set **Root Directory** to `frontend`.
2. Add the environment variable `VITE_API_URL` = `https://YOUR-API.onrender.com`
3. Deploy, and copy the address Vercel gives you.

## 4. Connect them

In Render, change `FRONTEND_ORIGINS` to the exact Vercel address, such as `https://your-app.vercel.app`, and save.
Without this, login fails with "Cannot reach the server".

## 5. Check the live app

- Log in as each role in a private window.
- As the instructor, generate one AI question.
- As a student, start a test and refresh the page. The timer must continue.
- Refresh on an inner page. It must not show a 404.

## Reset the demo data

After testing, put the demo data back. **This deletes everything in the database it points at.** On your computer,
set `DATABASE_URL` in `backend/.env` to the Neon string, run `python -m app.seed --reset`, then remove that line again.
