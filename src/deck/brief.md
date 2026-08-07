# PDOS — Private Discovery Oracle System

## What It Is

PDOS is an enterprise document search assistant with clearance-gated retrieval. Employees search across a document corpus via a chat interface, but results are filtered by their assigned clearance tier (All Staff, Management, Executive). When the best match requires a higher clearance, the system surfaces a "Request Access" action.

## Key Users

- **HR/Admin** — manages employees, documents, and access requests
- **Employee** — searches documents, requests elevated access

## Tech Stack

- **Frontend:** React 18 + TypeScript + Tailwind CSS v4
- **Backend:** Supabase (Auth, PostgreSQL + pgvector, Edge Functions, Realtime)
- **AI:** Fireworks AI (embeddings, chat completions, reranking)

## Demo Pairs

Query TopicManagement Doc (vague)Executive Doc (detailed)CompensationDoc 11 — Performance Review CycleDoc 13 — Compensation BandsReorganizationDoc 12 — FAQ: Org ChangesDoc 14 — Reorg & Headcount Plan

A management-clearance employee gets a vague answer on compensation from Doc 11, then can request access to Doc 13 which reveals the actual salary bands.