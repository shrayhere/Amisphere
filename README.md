# Amisphere — Campus Management Platform (Inspired by Amizone)

A role-based campus ERP for students, teachers and HODs, with real logins, a shared database, live updates and an AI notes generator.

**Status:** v1.0 – complete

## Live Demo

- **App:** https://amisphere-beta.vercel.app
- **Shared Demo Password:** `Amisphere@2026`

| Role | Demo ID | Password |
| :--- | :--- | :--- |
| **Student** | `DIP2024STU001` | `Amisphere@2026` |
| **Teacher (Faculty)** | `FAC001` | `Amisphere@2026` |
| **HOD** | `HOD001` | `Amisphere@2026` |

*(Or use the 1-click **Quick Demo Fill** buttons on the login screen.)*

### Try This Flow
1. Log in as **Teacher** (`FAC001`) → mark today's attendance and post a notice.
2. Log out → log in as **Student** (`DIP2024STU001`) → see your attendance and the notice update.
3. Raise a doubt → log in as **Teacher** (`FAC001`) to reply (or forward to **HOD** `HOD001`).

## Screenshots

| Student Dashboard | Teacher Attendance Marking |
| :---: | :---: |
| ![Student Dashboard](docs/images/student-dashboard.png) | ![Teacher Attendance](docs/images/teacher-attendance.png) |

| Student Support & Request Timeline | HOD Overview & Live Metrics |
| :---: | :---: |
| ![Student Support](docs/images/student-support.png) | ![HOD Dashboard](docs/images/hod-dashboard.png) |

## What Each Role Can Do

| Role | Capabilities |
| :--- | :--- |
| **Student** | View live subject attendance % (with `<75%` warnings), class notices (`New` badge), published course notes, marks & published exams, and raise doubts/requests with a live status timeline. |
| **Teacher** | Mark class attendance, enter internal marks, generate study notes with AI (Gemini) and publish them, post class notices, manage timetables/exams, and reply to or escalate student requests to the HOD. |
| **HOD** | View department attendance averages, students below 75%, weekly notices, and pending requests; approve/reject escalated requests; publish exam schedules; reset demo data (`HOD001`). |

## AI Notes Generator

Teachers can generate study notes on any topic (summary, detailed notes, or key points with quiz questions) using Google Gemini.

- The Gemini call runs inside a Supabase Edge Function (`generate-notes`), never in the browser, so the API key stays server-side.
- Only logged-in faculty can call it (the function checks the user's JWT and role); students are rejected.
- Each teacher is limited to 10 generations a day, and output length is capped.
- Generated notes are editable and carry an "AI-generated – review before sharing" label before they're published to a class.

## Architecture

```mermaid
flowchart LR
    UI["React + Vite SPA (Vercel)"] -->|"Auth (signInWithPassword / JWT)"| Auth["Supabase Auth"]
    UI -->|"Reads & Writes (Row Level Security)"| DB[("Supabase Postgres")]
    DB -->|"postgres_changes + focus sync"| RT["Supabase Realtime"]
    RT -->|"Live state refresh"| UI
    UI -->|"AI notes (faculty JWT)"| EF["Supabase Edge Function: generate-notes"]
    EF -->|"Server-side API key"| GM["Google Gemini API"]
```

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, React Router 7, Tailwind CSS 3 |
| **Charts & UI** | Recharts, React Icons, React Toastify, React Calendar |
| **Backend & Auth** | Supabase (Auth, Postgres with RLS, Realtime, RPC) |
| **AI** | Google Gemini (via Supabase Edge Function) |
| **Hosting** | Vercel |

## Security

- Supabase Auth for every login; Row Level Security is enabled on every table, so each student only sees their own data.
- Role-based routes: students and faculty can't open HOD pages.
- No secrets in the frontend: the service role key is used only for local seeding, and the Gemini key lives only as an Edge Function secret.

## Run Locally

1. Clone the repo and install dependencies:
   ```bash
   git clone https://github.com/shrayhere/Amisphere.git
   cd Amisphere
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Supabase project values (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` for local seeding only).
3. Run `supabase/schema.sql` in the Supabase SQL Editor, seed demo users and classes, and start Vite:
   ```bash
   npm run seed
   npm run dev
   ```

## What's Real vs Sample Data

- **Real (persisted in Supabase with Row Level Security):** Authentication & profiles, class attendance registers, internal marks, published exam schedules, class notices, published notes, timetables, student → teacher → HOD doubts/requests, and HOD dashboard metrics.
- **Sample Data (labeled in the UI):** Student fee breakdown/payment receipts, past-semester CGPA history chart, faculty advisor contact card, summer semester eligibility, and teacher salary summary.

## Author & License

Built by **Shaurya Gupta** — [LinkedIn](https://linkedin.com/in/shaurya-gupta-26533b397) · [GitHub (@shrayhere)](https://github.com/shrayhere)  
Licensed under the [MIT License](LICENSE).
