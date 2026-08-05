# PDOS (Private Discovery Oracle System) — Vendor Deck Brief

## Company & Product
- Company name: NovaTech
- Product name: PDOS (Private Discovery Oracle System)
- Tagline: AI-powered document search, governed by clearance
- Presenter / date: lablab.ai Natively.builder Hackathon — August 2026

## Problem
Enterprise teams need instant answers from internal documents, but sensitive information (compensation bands, restructuring plans, legal settlements) must be restricted by clearance level. Existing tools either give everyone full access or block search entirely. Employees waste hours hunting for information they're allowed to see — and accidently expose what they shouldn't.

## Solution
PDOS is a clearance-gated AI document search assistant. Employees ask questions in natural language; the system retrieves answers from approved documents at or below their clearance tier. When the best match requires higher clearance, PDOS surfaces a "Request Access" action instead — creating a seamless human-in-the-loop approval workflow.

## Key Features
1. **Clearance-Gated RAG** — Semantic search over pgvector embeddings, filtered by user's clearance tier (All Staff → Management → Executive)
2. **Intelligent Access Requests** — One-click request for restricted documents; HR approves/denies via a review queue
3. **HR Admin Panel** — Full user management, document ingestion (PDF upload → chunking → embedding), audit trail
4. **Real-time Notifications** — Instant toast alerts when access requests are approved via Supabase Realtime

## How It Works
1. **Ask** — Employee types a natural language query in the chat interface
2. **Search** — Edge Function generates a Fireworks embedding, runs pgvector similarity search filtered by clearance
3. **Respond** — If matches are at or below clearance → AI-generated answer. If best match is above clearance → "Request Access" button appears
4. **Approve** — HR admin reviews the request queue, approves or denies; employee gets a real-time notification to re-run their query

## Social Proof
- Built during the Natively.builder hackathon with a fully seeded 19-document enterprise knowledge base
- Three-tier clearance model (All Staff / Management / Executive) with realistic demo pairs
- Complete audit trail tracking every access request from creation to resolution

## Pricing
Not applicable — open-source hackathon project. Designed for enterprise deployment with per-seat or self-hosted licensing.

## Case Study
- **Context:** Alex (Management clearance) asks about compensation bands.
- **Before:** PDOS returns a high-level description of the performance review process (doc 11) — vague, no salary numbers
- **After:** Alex clicks "Request Access," HR approves, re-runs the query → PDOS reveals the full compensation band table (doc 13) with L3–L5 salary ranges
- **Key result:** Zero security leaks. Controlled, auditable access escalation.

## Call to Action
Try the live demo. Explore the codebase. Deploy PDOS for your enterprise.

## Contact
Built by the PDOS team at lablab.ai Natively.builder Hackathon 2026