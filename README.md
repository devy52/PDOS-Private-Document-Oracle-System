<div align="center">

# 🛡️ PDOS
### Private Discovery Oracle System

**Enterprise document search that already knows what you're allowed to see — and asks on your behalf when you need more.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-pdos.nativelyai.app-14B8A6?style=for-the-badge)](https://pdos.nativelyai.app)
[![Built with native.builder](https://img.shields.io/badge/Built%20with-native.builder-4F8FF7?style=for-the-badge)](https://native.builder)
[![Hackathon](https://img.shields.io/badge/AI%20Factory-Hackathon-1A3A5F?style=for-the-badge)](https://lablab.ai)

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](#-tech-stack)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20pgvector-3ECF8E?logo=supabase&logoColor=white)](#-tech-stack)
[![Fireworks AI](https://img.shields.io/badge/Fireworks%20AI-GPT--OSS%20120B%20%2B%20Qwen3-orange)](#tech-stack)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](#-tech-stack)

</div>

---

## 📋 Table of Contents

- [Overview](#-overview)
- [The Problem](#-the-problem)
- [How It Works](#how-it-works)
- [Key Features](#-key-features)
- [Security Architecture](#-security-architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#-project-structure)
- [Documentation](#-documentation)
- [Local Development](#-local-development)
- [Built with native.builder](#built-with-nativebuilder)
- [Future Scope](#-future-scope)

---

## 🔎 Overview

PDOS is an internal document search assistant for a company (demoed here as fictional **NovaTech Inc.**) where retrieval is filtered by the employee's clearance tier — **All Staff**, **Management**, or **Executive**. When the best answer to a question lives in a document above someone's clearance, PDOS doesn't just refuse — it turns the question into a live access request an HR/Admin can approve, deny, or revoke, and the answer unlocks the moment access changes.

**👉 [Try the live app](https://pdos.nativelyai.app) ( Backend has been suspended )**

---

## 🧩 The Problem

Organizations suffer from **institutional amnesia** — knowledge trapped in silos across departments, forcing employees into an endless loop of manual searching and shoulder-tapping colleagues just to find basic, reliable information. Every employee hits this wall, from new hires to PMs, and it only gets worse the moment the one person who knew the answer leaves.

Most internal search tools solve this badly in one of two ways: lock everything down (employees hit dead ends and go find someone anyway), or expose everything to everyone (a real security problem). PDOS is built around the middle path — **answer what you can, and make "the rest" a fast, auditable request instead of a wall.**

---

## How It Works

```mermaid
flowchart TD
    A["👤 Employee asks a question"] --> B["🔎 Hybrid retrieval<br/>vector search + full-text, RRF-fused"]
    B --> C{"🔐 Clearance check<br/>enforced via Postgres RLS"}
    C -->|"At or below clearance"| D["✅ Answer generated<br/>with numbered citations"]
    C -->|"Above clearance"| E["🚫 Request Access shown<br/>instead of an answer"]
    D -.->|"if more exists above clearance"| E
    E --> F["📨 Request logged for HR/Admin"]
    F --> G{"HR/Admin decision"}
    G -->|"Approve"| H["🔓 Same query now answers<br/>on next ask"]
    G -->|"Deny"| I["🔒 Stays blocked"]
    H -.->|"Revoke, anytime"| E
    F --> J["📜 Every action written to<br/>the permanent audit log"]

    style A fill:#1A1D27,stroke:#4F8FF7,color:#E8EDF2
    style D fill:#1A1D27,stroke:#10B981,color:#E8EDF2
    style E fill:#1A1D27,stroke:#F59E0B,color:#E8EDF2
    style H fill:#1A1D27,stroke:#14B8A6,color:#E8EDF2
    style J fill:#1A1D27,stroke:#2D3042,color:#9CA3AF
```

<details>
<summary><strong>See the request lifecycle in more detail</strong></summary>

```mermaid
sequenceDiagram
    participant E as Employee
    participant S as search-documents
    participant DB as Postgres (RLS)
    participant A as HR/Admin

    E->>S: Ask a question
    S->>DB: Hybrid search (vector + full-text)
    DB-->>S: Ranked candidates
    S->>DB: Split by clearance tier
    alt Nothing accessible is relevant
        S-->>E: "Request Access" + document name
        E->>A: Request created (logged)
        A->>DB: Approve / Deny
        DB-->>E: Realtime status update
        E->>S: Re-ask the same question
        S-->>E: Full answer, now unlocked
    else Accessible answer exists
        S-->>E: Answer with citations
        Note over S,E: If something better exists above<br/>clearance, it's flagged too — not hidden
    end
```

</details>

---

## ✨ Key Features

<details open>
<summary><strong>Employee experience</strong></summary>

- Chat-style natural language search over the document corpus
- Answers cite sources with numbered references, like a research paper
- Clear signal when better information exists above your clearance — with one click to request it
- "My Requests" panel tracking the status of everything you've asked for
- Self-service password change

</details>

<details>
<summary><strong>HR/Admin control panel</strong></summary>

- Create, deactivate, or fully delete employee accounts — never self-service signup
- Assign and change clearance tiers at any time, effective immediately
- Upload real PDF documents with metadata (project, lead, budget, clearance tier) — parsed and embedded automatically
- Review, approve, deny, or **revoke** access requests, with the effect landing on the employee's very next query
- Full audit log: every request, every decision, every reviewer, timestamped

</details>

<details>
<summary><strong>Security, by design</strong></summary>

- Row Level Security enforced **at the database layer** — not just hidden in the UI
- Clearance and role live in a server-controlled column, never in client-editable session data
- Every Edge Function independently verifies its own caller — no shared trust assumptions
- A real self-escalation vulnerability was found and closed during development (see [Documentation](#-documentation))

</details>

---

## 🔐 Security Architecture

| Layer | What's enforced |
|---|---|
| **Database (RLS)** | An employee querying the database *directly*, bypassing the app entirely, still can't see above their clearance |
| **Edge Functions** | Every function checks its own caller's identity and role — HR-only actions reject non-admins with a clean 403 |
| **Auth** | Employees never self-register; accounts only exist because HR created them |
| **Audit Trail** | Every access decision — requested, approved, denied, revoked — is permanently logged with who, what, and when |

> Clearance tiers, from lowest to highest: **All Staff → Management → Executive**

---

## Tech Stack

| | |
|---|---|
| **Platform** | [native.builder](https://native.builder) — Product Architect (PRD) + Builder agent (full-stack generation) |
| **Frontend** | React, TypeScript, Tailwind CSS, Vite |
| **Backend** | Supabase — Auth, Postgres + pgvector, Row Level Security, Edge Functions (Deno) |
| **Retrieval** | Hybrid search — vector similarity + Postgres full-text, fused by reciprocal rank |
| **AI / Embeddings** | Fireworks AI — Qwen3 embeddings for semantic search, `gpt-oss-120b` for grounded, cited answers |
| **PDF Ingestion** | `pdfjs-dist` (Mozilla PDF.js) — client-side text extraction |

---

## 📁 Project Structure

<details>
<summary><strong>Click to expand the repo layout</strong></summary>

```
pdos/
├── src/
│   ├── components/
│   │   ├── Auth/              # Login
│   │   ├── Employee/          # Chat search interface
│   │   ├── HRAdmin/           # Employee mgmt, documents, access requests, audit log
│   │   └── shared/            # Profile, badges, modals
│   ├── lib/                   # Supabase client, types, constants
│   ├── deck/                  # 📊 Pitch deck (brief.md + index.html)
│   └── App.tsx / main.tsx
├── supabase/
│   └── functions/             # All server-side logic (Deno Edge Functions)
│       ├── search-documents/  # Hybrid retrieval + clearance gating + citations
│       ├── request-access/
│       ├── approve-access/
│       ├── create-employee/
│       ├── delete-employee/
│       ├── embed-document/
│       ├── re-embed-documents/
│       ├── send-credentials/
│       └── update-password/
├── package.json
└── README.md
```

</details>

---

## 📚 Documentation

| Document | What's in it |
|---|---|
| 🎥 [Pitch Deck](./src/deck/brief.md) | Full project brief and rendered deck ([HTML version](./src/deck/index.html)) |
| 📄 [Product Requirements Document](./PRD.md) | Full spec — data model, user flows, acceptance criteria *(verify path)* |
| 🎨 [Design System](./design-system/README.md) | Color tokens, typography, component specs *(verify path)* |

---

## 💻 Local Development

```bash
git clone https://github.com/devy52/pdos.git
cd pdos
npm install
npm run dev       # starts the Vite dev server
npm run build      # production build
npm run typecheck  # tsc --noEmit
```

You'll need your own Supabase project (with `pgvector` enabled) and a Fireworks AI API key configured as Edge Function secrets — see the PRD for the full schema and required secrets.

---

## Built with native.builder

Built end-to-end on the platform, not bolted on after:

1. **Product Architect** scoped the full PRD from an initial brief — data model, user flows, acceptance criteria — before a line of code was written
2. **Builder agent** generated the complete React frontend and Supabase backend: auth, schema, Row Level Security policies, and every Edge Function
3. **Iterated** through native.builder's chat interface across many rounds — integration fixes, new features, security hardening, and UI polish
4. **Published directly** from native.builder — [pdos.nativelyai.app](https://pdos.nativelyai.app) is the platform's own build output

---

## 🚀 Future Scope

- **Team-lead uploads** — a dedicated Manager role submitting project docs on completion, gated behind its own HR approval step
- **Relational knowledge graph** — linking documents to the people and projects behind them
- **Time-limited access** — requested duration on each grant, with automatic expiry
- **Predictive surfacing** — proactively suggesting relevant documents based on an employee's active task

---

<div align="center">

**[pdos.nativelyai.app](https://pdos.nativelyai.app)** · Built for the native.builder AI Factory Hackathon

</div>
