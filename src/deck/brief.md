# PDOS — Vendor Deck Brief

## Company & Product
- Company name: PDOS (Private Discovery Oracle System)
- Product name: PDOS
- Tagline: Private Discovery Oracle System — clearance-gated enterprise document search
- Presenter / date: XDEV / 2026

## Problem
Enterprises store critical knowledge across thousands of documents, but sensitive information needs protection. Traditional search tools either expose everything or hide too much — forcing employees into inefficient workarounds, email chains, and manually requesting access to documents they don't even know exist.

## Solution
PDOS is a clearance-gated enterprise document search assistant that lets employees search naturally while automatically filtering results by their assigned security clearance tier. When the best answer requires higher clearance, PDOS surfaces a frictionless "Request Access" workflow instead of returning a dead end.

## Key Features
1. **Clearance-Gated Search** — Semantic vector search that respects role-based access (All Staff / Management / Executive)
2. **Frictionless Access Requests** — One-click request flow with HR/Admin review and realtime notifications on approval
3. **Document Intelligence** — AI-powered PDF ingestion with automatic text extraction, chunking, and embedding into pgvector
4. **Enterprise Audit Trail** — Complete chronological log of all access requests, approvals, denials, and review actions

## How It Works
1. **Ingest** — HR/Admin uploads PDFs with metadata and clearance tier; text is extracted, chunked, and embedded into pgvector
2. **Search** — Employee types a natural language query; PDOS generates an embedding and performs clearance-filtered vector similarity search
3. **Respond** — Matching content at or below the employee's clearance is returned as a natural language answer via LLM
4. **Escalate** — Best match requires higher clearance? PDOS shows a "Request Access" button instead — HR reviews, approves, and results unlock

## Social Proof
[Omitted — hackathon project]

## Pricing
Enterprise license — contact us for pricing and deployment options. Built on Supabase + Fireworks AI for scalable, private deployment.

## Case Study
- **Scenario:** A Management-clearance employee searches for "compensation bands"
- **Before:** Only sees vague process documentation (Performance Review Cycle — doc 11) without actual salary figures
- **After:** Requests access, HR approves, re-runs query — now sees Executive-level Compensation Bands with exact salary ranges by level
- **Key result:** Request-to-access in under 30 seconds with full audit trail

## Call to Action
Try the live demo — search across 19 seeded documents spanning three clearance tiers, request access, and experience clearance-gated enterprise search firsthand.

## Contact
XDEV — pdos project
Built with Supabase + Fireworks AI + React + pgvector