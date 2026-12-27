# Submission notes

## Requirement checklist

### Functional requirements

| Requirement | Status | Where to see it |
|---|---|---|
| User authentication and role-based access | Done | Login page (log in and register); three demo accounts |
| Admin manages students, instructors and courses | Done | Admin > People, Courses |
| Course and learning material management | Done | Course > Materials; Student > Learn |
| AI questions by topic, difficulty or material | Done | Instructor > Course > Questions > Generate with AI |
| Review, editing and approval of AI questions | Done | Instructor > Course > Questions |
| MCQ tests with configurable duration and passing marks | Done | Instructor > Course > Tests |
| Automatic grading and results | Done | Student > Tests, then Results |
| Student and instructor dashboards | Done | Dashboard |
| Topic-wise performance analysis | Done | Dashboard, test results, Reports |
| Personalized recommendations | Done | Student > Dashboard > What to study next |
| Search, filtering and reporting | Done | Courses, People, Questions, Materials, Reports (CSV) |
| Responsive design | Done | Any page on a phone |

### Business rules

| Rule | Status | How to check |
|---|---|---|
| Only enrolled courses are accessible | Done | As student@demo.com, open `/courses/3` |
| Timer continues after refresh | Done | Refresh during a test |
| Duplicate submissions prevented | Done | Open one test in two tabs and submit both |
| Answers hidden until release | Done | Look at the network tab during a test |
| AI questions need approval before publishing | Done | Drafts are not offered when creating a test |
| Statistics from database records | Done | Submit a test and see the figures change |
| Recommendations below 50% in a topic | Done | Student dashboard |

## AI usage declaration

**Inside the app:** the Google Gemini API writes draft multiple-choice questions. The backend checks each one for
valid structure, and the instructor must approve it before students can see it.

**During development:** Claude, an AI assistant by Anthropic, was used extensively. It generated most of the
application code, the automated tests, the demo data and the first drafts of this documentation.

**My own work:** I chose the technologies from the options in the assignment, with guidance from Claude. I set up my
Neon, Gemini and Vercel accounts, added the secret keys and deployed the app.

I tested the live app as admin, instructor and student. I found that pages loaded slowly, there was too little demo
data, and the student had too few tabs, and I asked for these to be improved. I also asked for the registration page
and a better design.

I recorded the demo video and explained the main code files in it.

## Known limitations

- The free database and server sleep when idle, so the first request can take a few seconds.
- AI generation uses Gemini's free quota. If the limit is reached, the app says so and asks the user to wait. Each
  instructor can generate up to 100 AI questions a day.
- AI questions can contain factual mistakes. This is why instructor approval is required.
- Scanned PDFs contain images, not text, so the AI cannot read them. Only the first 20,000 characters of a material
  are sent to the AI.
- Uploads are limited to PDF, TXT and MD files of up to 4 MB.
- Email addresses are not verified when somebody registers.
- There is no password reset by email. The admin sets a new password.
- There is no limit on repeated login attempts.
- Recommendations follow fixed rules based on topic scores. They are not written by AI.
- Nothing stops a student from using another device during a test.
