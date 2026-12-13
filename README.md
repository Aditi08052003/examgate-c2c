# ExamGate

A lightweight, serverless C2C online examination platform where teachers create restricted-access, timed multiple-choice assessments for specific students and track their scores in real time.

## Key Features
* **Role-Based Authentication:** Separate portals and permissions for Teachers and Students powered by Supabase Auth.
* **Restricted Access Control:** Exams are visible only to explicitly whitelisted student emails via PostgreSQL Row-Level Security (RLS).
* **Timed Exam Engine:** Live countdown timer with automatic submission on timeout.
* **Automated Grading & Review:** Instant score calculation, answer-key breakdown after submission, and persistent progress tracking for teachers.

## Tech Stack
* **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES Modules)
* **Backend & Database:** Supabase (Auth + PostgreSQL + RLS)
* **Hosting:** GitHub Pages / Vercel
