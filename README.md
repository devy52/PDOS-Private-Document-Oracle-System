# PDOS (Private Discovery Oracle System)

Enterprise document search assistant with clearance-gated retrieval. Built with React, TypeScript, Tailwind v4, and Supabase.

## Features

- **Clearance-gated search** — Documents are filtered by employee clearance tier
- **Request Access workflow** — Request elevated access when search hits restricted content
- **HR/Admin panel** — Manage employees, documents, and access requests
- **Audit trail** — Complete log of all access requests and outcomes
- **Dark enterprise UI** — Professional dark theme throughout

## Quick Start

```bash
npm install
npm run dev
```

## Demo Credentials

- **HR Admin:** admin@pdos.demo / (temporary password shared out-of-band)
- **Employee:** alex@pdos.demo / (temporary password shared out-of-band)

## Architecture

- **Frontend:** React 18 + TypeScript + Tailwind CSS v4
- **Backend:** Supabase (Auth, PostgreSQL + pgvector, Edge Functions, Realtime)
- **AI:** Fireworks AI (embeddings via nomic-embed-text-v1.5, chat completions, reranking)