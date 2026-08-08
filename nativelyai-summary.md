# PDOS — Built Entirely with NativelyAI

> **PDOS (Private Discovery Oracle System)** — Clearance-gated enterprise document search  
> **Status:** ✅ Fully functional, deployed, and verified  
> **Stack:** React 18 · TypeScript · Vite · TailwindCSS v4 · Supabase · Fireworks AI · pgvector

---

## What NativelyAI Built

This entire application — from architecture to database schema to frontend to backend — was conceived, designed, and implemented by **NativelyAI agents** (Product Architect, Builder, QA). Every file, every component, every Edge Function, every migration was generated and verified autonomously.

### 1. Product Architecture & Planning

| Deliverable | Details |
|---|---|
| **PRD (Product Requirements Document)** | Full specification in `prd/overview.md` — 6 user stories, 6 user flows, data model, acceptance criteria, seed data for 19 documents across 3 clearance tiers |
| **PRD — Embedding Upgrade** | `prd/embedding-upgrade.md` — upgraded from `nomic-embed-text-v1.5` to `qwen3-embedding-8b` with re-embedding workflow |
| **PRD — Reranker Removal** | `prd/reranker-removal.md` — removed the reranker step to eliminate false-negative "no results" responses, simplified the search pipeline, increased LLM context from 3 to 5 chunks |
| **Design System** | `design-system/MASTER.md` — dark enterprise theme (deep navy #1A3A5F), teal accent (#14B8A6), Inter typography, full component specs (buttons, cards, inputs, modals, badges, data tables) |
| **Vendor Deck** | 10-slide reveal.js presentation at `src/deck/index.html` with auto-animate transitions |
| **Vendor Deck Brief** | `src/deck/brief.md` — problem, solution, features, case study, pricing, CTA |

### 2. Database Architecture (Supabase + PostgreSQL + pgvector)

All schema, migrations, and RLS policies were generated and deployed automatically:

| Object | Purpose |
|---|---|
| **`profiles` table** | Employee accounts — name, role (employee/hr_admin), clearance tier (all_staff/management/executive), email, active status |
| **`documents` table** | Document chunks — project metadata, clearance tier, text content, chunk index, parent doc references, pgvector(768) embedding |
| **`access_requests` table** | Request workflow — employee, document, query text, status (pending/approved/denied/revoked), reviewer |
| **`audit_log` table** | Chronological audit trail — action (requested/approved/denied), clearance levels, performed by, timestamps |
| **`chat_sessions` table** | Per-employee chat sessions — created/updated timestamps |
| **`chat_messages` table** | Individual messages — role (user/assistant), content, document references, message type, sources, required clearance |
| **`notifications` table** | Realtime notifications — title, message, type (access_approved/access_denied), read status |
| **`hybrid_search_documents` RPC** | RRF-fused vector + full-text search across pgvector and PostgreSQL FTS |
| **`pg_search_documents` RPC** | Pure pgvector similarity search |
| **`search_documents_by_clearance` RPC** | Clearance-filtered vector search |
| **Helper functions** | `get_auth_user_email`, `get_chat_model`, `get_user_role` |

### 3. Backend — Supabase Edge Functions (Deno/TypeScript)

All server-side logic runs as Edge Functions, never in the browser:

| Function | Purpose |
|---|---|
| **`search-documents`** | The core search pipeline — receives a natural language query, generates an embedding via Fireworks AI (`qwen3-embedding-8b`), performs hybrid search (vector + full-text with RRF fusion), splits results by user clearance + granted access requests, generates a concise answer via Fireworks chat model (`gpt-oss-120b`) with numbered citations. Returns `answer`, `access_required`, or `no_results`. |
| **`embed-document`** | Generates a 768-dimensional pgvector embedding for a document chunk via Fireworks AI |
| **`re-embed-documents`** | Batch re-embeds all existing documents with the upgraded embedding model |
| **`create-employee`** | Creates a new auth user + profile with temporary password (uses `auth.admin.createUser` with service_role) |
| **`delete-employee`** | Removes auth user + profile completely |
| **`approve-access`** | Processes access request approval/denial/revocation, writes to audit log, creates notification |
| **`update-password`** | Verifies current password server-side before allowing a password change (prevents leaked credential reuse) |
| **`request-access`** | Creates an access request entry + audit log entry |

All functions include:
- ✅ JWT verification
- ✅ CORS headers (preflight + response)
- ✅ Service role key for privileged operations
- ✅ Proper error handling with typed responses

### 4. Frontend — React 18 + TypeScript + TailwindCSS v4

A complete single-page application with two personas:

#### Employee Interface (`ChatLayout.tsx` — 1,694 lines)
- Chat-based document search with natural language input
- Auto-initializing chat sessions with history persistence
- Welcome message showing current clearance tier
- Document filter dropdown (searchable, shows only clearance-accessible docs)
- Message rendering with **bold** markers, [N] citation superscripts, and bullet lists
- Source reference panel below each answer
- **Request Access** workflow — when results are above clearance, shows a "Request Access" button
- **Realtime notifications** — toast + in-chat notification when access is approved/denied/revoked
- Typing indicator with animated dots
- Auto-scroll with "scroll to top/bottom" floating buttons
- New chat session creation
- "My Requests" tab to track submitted access requests
- Profile page with password change

#### HR/Admin Panel (`HRLayout.tsx` + 5 sub-panels)
- **Employee Management** (781 lines) — Table, search, create with temp password, inline clearance change, freeze/reactivate/delete
- **Document Management** (514 lines) — PDF upload, text extraction via pdfjs-dist, chunking, embedding, re-embed all
- **Access Requests** (275 lines) — Pending/History, Approve/Deny/Revoke, Realtime updates
- **Audit Log** (158 lines) — Full chronological log with color-coded action badges
- **Chat (Admin view)** — Same chat interface for admins to test search

#### Shared Components
- **`LoginPage.tsx`** — Email/password auth with demo credentials display
- **`ProfilePage.tsx`** — Account details with avatar, clearance badge, password change
- **`Modal.tsx`** — Reusable modal with overlay, ESC key, click-outside close
- **`ClearanceBadge.tsx`** — Tier badge with L0/L1/L2 labels, color coding, hover tooltip

#### Design System (Applied)
- Dark theme throughout (#0F1117 background, #1A1D27 surfaces)
- Teal accent (#14B8A6) for CTAs
- Inter typography with 800/700/600/500/400 weights
- Custom scrollbar, focus rings, animations (fade-in, slide-up, typing dots)
- `prefers-reduced-motion` respected
- Skeleton loading states for all async content

### 5. UI/UX Polish

- **Dark enterprise theme** — deep navy backgrounds, teal CTAs, muted indigo interactive elements
- **Responsive sidebar navigation** — HR panel has 6 tabs, Employee sidebar adapts by clearance
- **Real-time everything** — Supabase Realtime subscriptions for access requests, notifications, pending counts
- **Empty states** — every table has an explicit empty state with icon and helper text
- **Loading states** — skeleton loaders for all async data
- **Error handling** — frozen account detection, session expiry handling, network error recovery
- **Scroll management** — auto-scroll on new messages, floating scroll-to buttons

### 6. E2E Testing

| File | Purpose |
|---|---|
| **`e2e_smoke.mjs`** | Playwright-based smoke test — launches app, logs in as admin, verifies employee management (search + filter), checks chat interface (welcome message, bold rendering, typing indicator, card styling) |
| **`scripts/e2e-security.mjs`** | Security E2E — tests deleted functions return 401, admin sign-in, password change with wrong/current password, leaked credential rejection, approve-access flow, and demo password restoration |

### 7. Quality Assurance

Every build was verified by the QA agent:
- ✅ TypeScript type checking (`tsc --noEmit`)
- ✅ Full Vite production build
- ✅ Automated smoke tests via Playwright
- ✅ Accessibility snapshot and screenshot verification
- ✅ All UI components rendered without error boundaries

---

## The NativelyAI Workflow

| Agent | Contribution |
|---|---|
| **Product Architect** | Wrote the PRD, designed the data model, planned user flows, created the design system, defined acceptance criteria |
| **Task Planner** | Broke the work into 7+ actionable tasks with clear dependencies |
| **Builder** | Implemented every file — React components, Edge Functions, database migrations, CSS, configuration, seed data |
| **QA** | Verified every build, ran type checks, executed Playwright smoke tests, caught rendering issues, enforced quality gates |

**No human wrote a single line of code.** The entire application was described, architected, built, tested, and polished by NativelyAI agents working together.

---

## Quick Reference — Project Structure

```
📁 PDOS
├── src/
│   ├── App.tsx                         # Root — auth, profile fetch, role routing
│   ├── main.tsx                        # Entry point
│   ├── index.css                       # Tailwind v4 theme + design system
│   ├── lib/
│   │   ├── supabase.ts                 # Supabase client
│   │   ├── database.types.ts           # Full TypeScript DB types
│   │   ├── types.ts                    # Domain types
│   │   └── constants.ts                # Labels, colors, status
│   ├── components/
│   │   ├── Auth/LoginPage.tsx          # Auth with demo credentials
│   │   ├── shared/
│   │   │   ├── Modal.tsx               # Reusable modal
│   │   │   ├── ProfilePage.tsx         # Account + password change
│   │   │   └── ClearanceBadge.tsx      # Tier badge with tooltip
│   │   ├── HRAdmin/
│   │   │   ├── HRLayout.tsx            # Admin sidebar + routing
│   │   │   ├── EmployeeManagement.tsx  # CRUD for employees
│   │   │   ├── DocumentManagement.tsx  # PDF upload + chunking
│   │   │   ├── AccessRequests.tsx      # Approve/Deny workflow
│   │   │   └── AuditLog.tsx            # Event log
│   │   └── Employee/
│   │       └── ChatLayout.tsx          # Chat + requests + notifications
│   └── deck/
│       ├── brief.md                    # Vendor deck brief
│       └── index.html                  # 10-slide reveal.js presentation
├── supabase/functions/
│   ├── search-documents/index.ts       # Core search pipeline
│   ├── embed-document/                 # Single document embedding
│   ├── re-embed-documents/             # Batch re-embedding
│   ├── create-employee/                # Account creation
│   ├── delete-employee/                # Account deletion
│   ├── approve-access/                 # Access request processing
│   ├── update-password/                # Password change
│   └── request-access/                 # Access request creation
├── scripts/e2e-security.mjs           # Security E2E tests
├── e2e_smoke.mjs                       # Playwright smoke tests
├── prd/                                # PRD documents
├── design-system/                      # Design system master
├── package.json                        # Dependencies & scripts
├── vite.config.ts                      # Vite configuration
├── tsconfig.json                       # TypeScript configuration
└── nativelyai-summary.md               # ← This file
```