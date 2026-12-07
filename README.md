# LifeFlow — Personal Life Management System

LifeFlow is a personal productivity operating system built for students to plan daily routines, track real focus time with timestamped timers, monitor habits and goals, write structured evening reflections, and review historical analytics.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (with Light & Dark Mode), Lucide React, Recharts, date-fns, Zod
- **Backend**: Express + TypeScript (`server.ts`, `/server/*`)
- **Authentication & Persistence**: Server-side `scrypt` password hashing, HMAC-signed `HttpOnly` session cookies + in-memory Bearer token, and atomic disk-persisted relational store (`data/lifeflow-store.json`)

## Features

- **Dashboard**: Personalized greeting, 8 daily KPIs, live timer widget, today's timeline, and planned-vs-actual / category distribution charts.
- **Daily Routine & Templates**: Date-specific schedules with overlap validation, reordering, copying routines independently across dates, and recurring templates (daily, weekdays, weekly, custom dates).
- **Running Activity Timer**: Single active timer enforced server-side; timestamp-based tracking preserves accurate elapsed seconds across browser refreshes without counting paused break time.
- **Categories**: 12 student-oriented defaults with custom colors, icons, daily targets, and soft deletion that preserves historical records.
- **Goals & Habits**: Daily/weekly/monthly/long-term goals plus habit tracking with weekly grid, monthly calendar heatmap, and streaks.
- **Daily Reflection**: Structured 3-part self-conversation, 1–5 daily self-ratings, and automated daily performance summary.
- **Analytics & History**: Daily, weekly, monthly, and custom range reports, monthly calendar view, activity search/filters, and complete JSON/CSV export.

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional environment variables (see `.env.example`):
   - `SESSION_SECRET`: Secret used to sign session tokens (defaults to a random in-memory secret if omitted).
3. Start the development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   ```
