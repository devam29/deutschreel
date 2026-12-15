# DeutschReel

Interactive German learning web application (A1–B1 Goethe vocabulary & grammar practice) built with Next.js 15, TypeScript, Tailwind CSS, and Postgres (PGlite / Neon).

## Overview

DeutschReel turns structured German vocabulary and grammar material into short, reel-style study sessions with interactive word-level breakdowns, grammar checks, and spaced practice.

## Features

- **Structured A1–B1 Curriculum:** Content ingestion and build pipelines (`scripts/extract-goethe.py`, `scripts/build-content.ts`) with automated grammar verification.
- **Interactive Word Tokens:** Tap-to-inspect German sentence components and vocabulary explanations.
- **Local & Cloud Database Support:** Runs locally with embedded PGlite (`@electric-sql/pglite`) and deploys to Neon Postgres (`@neondatabase/serverless`) on Vercel.
- **Safety & Testing:** Built-in secret scanning (`scripts/check-secrets.mjs`) and automated test suite (`npm test`).

## Quick Start

```bash
git clone https://github.com/devam29/deutschreel.git
cd deutschreel
npm install
cp .env.example .env.local
npm run db:migrate
npm run db:seed
npm run dev
```

Open `http://localhost:3000`.

## Tech Stack

- **Frontend:** Next.js 15, React 19, TypeScript, Tailwind CSS 4, Motion
- **Backend / Data:** Neon Serverless Postgres, PGlite, Gemini API (`@google/genai`)
- **Deployment:** Vercel
