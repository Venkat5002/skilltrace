# SkillTrace

A student learning and performance analytics platform, built for the DIGIT IT Internship technical assignment.
Instructors manage courses, generate questions with AI, run timed tests and see which topics need work. Students
take the tests and get study recommendations based on their scores.

- **Live app:** https://skilltrace-pi.vercel.app
- **Demo video:** https://youtu.be/ovYyA8Rzfhk ([full-quality copy on Google Drive](https://drive.google.com/file/d/1o6-nlhiyIH8_ilHpXLdnwHx4mi6GlANS/view?usp=sharing))
- **Submitted by:** Venigalla Venkata Rupin, 2311CS010689

The free server and database sleep when idle, so the first request can take a few seconds.

## Demo accounts

The password for every account is `Demo@1234`. All people and results are fictional.

| Role | Email | Good to look at first |
|---|---|---|
| Admin | admin@demo.com | People, all courses, reports |
| Instructor | instructor@demo.com | Dashboard, then Python Programming > Questions |
| Student | student@demo.com | Recommendations, then Learn, Tests and Results |

There are 6 courses, 15 students and about 40 finished tests. Each instructor sees only the courses they teach,
and each student sees only the courses they are enrolled in. The second instructor is leela@demo.com.

## Technology

| Part | Used |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Python, FastAPI, SQLAlchemy |
| Database | PostgreSQL (Neon). SQLite for local development |
| AI | Google Gemini API, called only from the backend |
| Hosting | Vercel (website and API, one project) |

## Run it on your computer

You need Python 3.11 or newer and Node.js 22.12 or newer.

### 1. Backend

Windows (PowerShell):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env
.venv\Scripts\python -c "import secrets; print(secrets.token_hex(32))"
```

macOS or Linux:

```bash
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
cp .env.example .env
.venv/bin/python -c "import secrets; print(secrets.token_hex(32))"
```

In `backend/.env`, paste the printed key after `SECRET_KEY=`, and a free
[Gemini API key](https://aistudio.google.com/apikey) after `GEMINI_API_KEY=`. Everything except AI generation works
without the Gemini key.

Then, on Windows (on macOS or Linux, write `.venv/bin/python`):

```powershell
.venv\Scripts\python -m app.seed
.venv\Scripts\python -m app.ai
.venv\Scripts\python -m uvicorn app.main:app --reload
```

The first command adds demo data, the second checks the Gemini key, and the third starts the API at
http://localhost:8000. Interactive API documentation is at http://localhost:8000/docs.

To delete everything and start again with fresh demo data, run `python -m app.seed --reset`.

### 2. Frontend

In a second terminal:

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

### Tests

```
cd backend
.venv\Scripts\python -m pytest
```

The tests cover every business rule. They use a temporary database and a stand-in for Gemini, never your `.env`
database. One test needs PostgreSQL row locks and is skipped on SQLite. To include it, set `TEST_DATABASE_URL` to an
**empty** PostgreSQL database, because its contents are erased.

## How it works

```
React (Vercel)  --HTTPS + login token-->  FastAPI (Vercel)  -->  PostgreSQL (Neon)
                                                 |
                                                 +--> Gemini API (key stays on the server)
```

```
backend/app/
  models.py        database tables
  security.py      passwords, tokens, role and enrolment checks
  ai.py            prompt, Gemini call and checking of the reply
  grading.py       saving answers, marking, closing expired tests
  analytics.py     every statistic and recommendation
  routers/         API routes
  seed.py          adds the demo data in seed_data.py and seed_questions.py
frontend/src/
  api.js           every call to the backend
  pages/           one file per screen (students also have Learn, MyTests and MyResults)
```

### Database

| Table | Purpose |
|---|---|
| users | All three roles, with hashed passwords |
| courses, enrollments | Who teaches and who studies what |
| topics | Label shared by materials and questions |
| materials | Notes, files and links |
| questions | Question bank, with source (manual or AI) and status |
| assessments, assessment_questions | Tests and the questions in them |
| attempts, attempt_answers | One attempt per student per test, and each answer |

### How each business rule is met

| Rule | Where |
|---|---|
| Students see only enrolled courses | `visible_courses()` in `security.py`, used by every course route |
| Timer continues after refresh | `expires_at` is stored when the test starts; the server works out the time left |
| No duplicate submissions | Unique constraint on (assessment, student), plus a row lock in `lock_attempt()` |
| Answers hidden until release | `read_attempt()` never sends them, and `read_result()` refuses until release |
| AI questions need approval | Saved as `draft`; `set_questions()` and `publish()` accept only `approved` |
| Statistics from real records | SQL queries in `analytics.py` |
| Recommendations below 50% | `recommendations()` in `analytics.py` links the topic's materials |

## Assumptions

- Anyone can register, but only as a student with no courses. The admin enrolls them, and creates instructor and
  admin accounts, because those roles must be controlled.
- Each course has one instructor. The admin decides who teaches and who is enrolled.
- Accounts are deactivated, not deleted, so past results are kept.
- Every question carries one mark. Unanswered questions count as wrong, and there is no negative marking.
- Each student can take a test once. If time runs out, the saved answers are graded.
- Scores stay hidden along with the answers until the instructor releases results.
- Releasing results closes the test, because the answers are then known to the class.
- A published test and its questions cannot be edited, so scores always match what students saw.
- Questions written by the instructor count as approved. AI questions always start as drafts.
- "Below 50%" means 49.9% or less. Exactly 50% is not a weak topic.

See [SUBMISSION.md](SUBMISSION.md) for the requirement checklist, AI usage declaration and known limitations, and
[DEPLOYMENT.md](DEPLOYMENT.md) for hosting steps.
