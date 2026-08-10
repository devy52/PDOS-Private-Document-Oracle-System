# PDOS (Private Discovery Oracle System) — Product Requirements Document

## Description

PDOS is an enterprise document search assistant with clearance-gated retrieval. Employees search across a document corpus via a chat interface, but results are filtered by their assigned clearance tier (All Staff, Management, Executive). When the best match requires a higher clearance, the system surfaces a "Request Access" action instead of returning the content. HR/Admin manages users, documents, and a human-in-the-loop review queue for access requests. The entire system uses a dark, minimal enterprise/security UI.

## Goals

- Enable clearance-gated semantic search over enterprise documents
- Provide a human-in-the-loop approval workflow for restricted content
- Give HR/Admin full control over user accounts, clearance tiers, and document ingestion
- Maintain a complete audit trail of all access requests and their outcomes
- Deliver a polished, dark-themed enterprise UI

## User Stories

- **HR/Admin:** I want to create employee accounts with a specific clearance tier, so employees can sign in and search documents appropriate to their role.
- **HR/Admin:** I want to upload project documents (PDFs) with metadata and a clearance tier, so the knowledge base stays current and appropriately classified.
- **HR/Admin:** I want to view and modify employee clearance tiers, so I can adjust access when roles change.
- **HR/Admin:** I want to see pending access requests and approve/deny them, so I control who sees restricted information.
- **Employee:** I want to ask questions in natural language, so I can find relevant documents quickly.
- **Employee:** I want to request access to documents above my clearance, so I can get approval when I have a legitimate need.
- **Employee:** I want to receive notifications when my access requests are approved or denied, so I know to re-run my query.

## User Flows

### 1. HR/Admin — Create Employee Account

1. HR/Admin logs in
2. Navigates to "Employee Management" panel
3. Clicks "Create Employee"
4. Fills in: Name, Email, Clearance Tier (All Staff / Management / Executive)
5. System generates a temporary password (shown once in a modal)
6. HR/Admin shares the password with the employee out-of-band
7. Employee logs in with email + temporary password (forced to reset on first login via Supabase)

### 2. HR/Admin — Upload Document

1. HR/Admin navigates to "Document Management" panel
2. Clicks "Add Document"
3. Fills in: Project Name, Description, Project Lead, Members, Budget, Clearance Tier
4. Uploads a PDF file
5. PDF text is extracted client-side via pdfjs-dist (Mozilla's PDF.js)
6. If the extracted text is long (configurable threshold, e.g. &gt; 2000 tokens), the text is split into chunks (paragraph/section boundaries); short documents remain as a single chunk
7. Each chunk is sent to an Edge Function which generates a Fireworks embedding and stores it in pgvector with the chunk index
8. Document appears in the document list

### 3. Employee — Search

1. Employee logs in and sees the chat interface
2. Types a natural language question
3. Request is sent to an Edge Function
4. Edge Function generates an embedding of the query via Fireworks
5. Performs pgvector similarity search (document-level result grouping), filtered by employee's clearance tier
6. Top results are sent as context to Fireworks chat completion for answer generation
7. Answer is returned to the chat UI

### 4. Employee — Request Access (elevated clearance needed)

1. Employee types a query
2. Vector search finds the best-matching documents
3. The best result has a clearance tier *above* the employee's
4. Instead of an answer, the UI shows "This information requires \[Clearance\] clearance"
5. A "Request Access" button is shown with the document name
6. Employee clicks it → an access request is created in the database

### 5. HR/Admin — Review Access Request

1. HR/Admin sees a badge/notification on the "Access Requests" tab
2. Opens the panel → sees request (employee name, document name, reason/query, timestamp)
3. Clicks Approve or Deny
4. Approval triggers a Realtime broadcast notification to the employee
5. On receiving the notification, the employee's UI shows a toast: "Your access request for \[Document\] was approved. Re-run your query to see the results."
6. The employee re-submits their query → now the higher-clearance document is included in results
7. The outcome is logged in the audit trail

### 6. Audit Log

1. HR/Admin opens "Audit Log" panel
2. Sees a chronological list of every access request with: Employee, Document, Clearance Level, Status, Timestamp, Reviewed By

## Design & UX

- **Theme:** Dark UI throughout — deep navy/dark grey backgrounds, muted accent colors (e.g. teal or indigo for interactive elements), monospace or clean sans-serif typography
- **Layout:** Sidebar navigation for HR/Admin panel; full-width chat view for employees
- **Components:** Minimal form fields, modal dialogs for sensitive actions (create account, approve/deny), toast notifications for realtime events
- **Feel:** Enterprise security tool — not consumer-friendly, but clean and professional

## Data Model

### `profiles` (extends auth.users)

ColumnTypeNotesiduuidPK, references auth.usersnametextroletext'employee' or 'hr_admin'clearance_tiertext'all_staff', 'management', 'executive'

### `documents`

ColumnTypeNotesiduuidPKproject_nametextdescriptiontextproject_leadtextmemberstext\[\]budgettextclearance_tiertext'all_staff', 'management', 'executive'text_contenttextExtracted from PDF (full doc or chunk)chunk_indexint0 for single-chunk docs; sequential for chunked docsparent_doc_iduuidnull for direct docs; references parent doc if chunkedembeddingvector(768)Fireworks nomic-embed-text-v1.5created_attimestamptzcreated_byuuidFK to profiles

### `access_requests`

ColumnTypeNotesiduuidPKemployee_iduuidFK to profilesdocument_iduuidFK to documents (parent doc)query_texttextThe original query that triggered the requeststatustext'pending', 'approved', 'denied'reviewed_byuuidnullable, FK to profilesreviewed_attimestamptznullablecreated_attimestamptz

### `audit_log`

ColumnTypeNotesiduuidPKemployee_iduuiddocument_iduuidclearance_tiertextDocument's clearanceemployee_clearancetextEmployee's clearance at time of requestactiontext'requested', 'approved', 'denied'performed_byuuidFK to profiles (who reviewed)created_attimestamptz

## Integrations

### Fireworks AI

- **Usage:** Embeddings (nomic-ai/nomic-embed-text-v1.5, 768 dimensions) and chat completions for answer generation
- **Credential:**
  - `FIREWORKS_API_KEY` — **SECRET**. Stored in Supabase Secret Manager, read only inside Edge Functions. Never sent to the browser.
- **Chat model:** Configurable via environment variable/secret (initial choice: `llama-v3p1-8b-instruct` — serverless, economical, sufficient for RAG-based answers). Model can be swapped by changing the secret without code changes.
- **Where code runs:** Edge Functions only. The client sends the raw query/PDF text to an Edge Function, which calls Fireworks for embedding/completion.
- **Transport:** REST (OpenAI-compatible). Request/response.
- **SDK:** `openai` npm package with `baseURL: "https://api.fireworks.ai/inference/v1"`

### Supabase

- **Auth:** Email/password login. HR/Admin creates accounts via `auth.admin.createUser()` inside an Edge Function using the service_role key.
- **Database:** PostgreSQL with pgvector extension for vector storage and similarity search.
- **Realtime:** Broadcast channel for push notifications to employees when access requests are approved/denied.
- **Edge Functions:** All server-side logic — account creation, document embedding, search, access request processing.

### pdfjs-dist (Mozilla PDF.js)

- **Usage:** Client-side text extraction from uploaded PDF files
- **Transport:** Runs entirely in the browser
- **Package:** npm package `pdfjs-dist`

## Acceptance Criteria

 1. HR/Admin can log in and create employee accounts with name, email, and clearance tier — a temporary password is displayed once.
 2. Employees cannot self-register; they can only log in with an HR-created account.
 3. HR/Admin can view all employees and change their clearance tier.
 4. HR/Admin can upload a PDF document with project metadata and a clearance tier — text is extracted via pdfjs-dist, chunked if long, and embedded into pgvector.
 5. Employees see a chat search interface on login.
 6. Search results respect clearance tiers — employees only see documents at or below their clearance.
 7. When the best match requires higher clearance, a "Request Access" button appears instead of the answer.
 8. HR/Admin sees pending requests and can Approve or Deny them.
 9. On approval, the employee receives a Realtime notification (toast) and can re-run their query to see results.
10. Audit log records every access request and its outcome with timestamps.
11. All AI calls (embeddings + completions) go through Edge Functions; the Fireworks API key never reaches the browser.
12. The UI uses a dark theme throughout.
13. The demo search experience works: a management-clearance employee querying about compensation gets a vague answer from doc 11 (Performance Review Cycle), then can request access to doc 13 (Compensation Bands) which reveals the actual numbers. Similarly for reorg questions (doc 12 → doc 14).

## Out of Scope

- Self-service password reset flow (temporary password is shared by HR/Admin out-of-band; Supabase built-in reset can be added later)
- Document editing or deletion (beyond initial HR/Admin upload)
- Batch document upload
- Mobile app or responsive design (this is a desktop-focused web app)
- Multi-tenancy / organization separation
- SSO / OAuth providers beyond email/password
- Streaming chat responses (initial MVP uses request/response)

## Open Questions

- None resolved.

## Implementation Notes

- Supabase must be connected (OAuth + project linked) before any Edge Functions can be deployed.
- Fireworks API key must be stored as a Supabase Edge Function secret (`FIREWORKS_API_KEY`) before the search function will work.
- The chat model name will be configurable via environment variable/secret (e.g., `FIREWORKS_CHAT_MODEL`) so the user can swap models later.
- The `documents` table needs a pgvector index (`ivfflat` or `hnsw`) for performant similarity search.
- Documents are chunked client-side before ingestion: text is split on paragraph boundaries at a configurable token threshold (\~2000 tokens). Each chunk becomes a document row with a `parent_doc_id` pointing to the parent. Short documents are stored as a single row with `chunk_index = 0` and `parent_doc_id = null`.
- Use RLS policies to enforce that employees can only read documents at or below their clearance tier from the documents table directly (for metadata display), while the search Edge Function uses the service role for embedding queries.
- The seed script will create 19 documents with full text content (see Seed Data section below) and embed them into pgvector, plus 2 sample accounts.
- Demo pairs: doc 11 (Management, Performance Review Cycle) ↔ doc 13 (Executive, Compensation Bands) — the Management doc gives a vague process description, the Executive doc has the real salary numbers. doc 12 (Management, FAQ: Organizational Changes) ↔ doc 14 (Executive, Reorg & Headcount Plan) — the FAQ is generic, the Executive doc has the actual restructuring plan.

## Seed Data

### Sample Accounts

NameEmailRoleClearance TierPriya Sharmaadmin@pdos.demohr_adminexecutiveAlex Chenalex@pdos.demoemployeemanagement

### All Staff Documents (6)

**1. Employee Handbook — General Policies**NovaTech's standard hours are 9:30 AM–6:30 PM IST, Monday–Friday, with flexible start times up to one hour either direction. Employees receive 18 paid holidays annually plus 12 sick days and 15 vacation days, prorated in the first year. Dress code is business casual, relaxed to casual on Fridays. All staff must complete the Code of Conduct training within 30 days of joining and annually thereafter. Harassment, discrimination, and retaliation are strictly prohibited; concerns can be raised confidentially with HR or through the anonymous ethics line.

**2. Company Benefits Overview**NovaTech offers three health insurance tiers — Base, Plus, and Family — covering employees and dependents, with premiums partially subsidized by the company. The retirement plan matches up to 6% of base salary after one year of employment. All employees receive an annual ₹15,000 wellness stipend usable for gym memberships, therapy, or fitness equipment. Parental leave is 26 weeks for primary caregivers and 8 weeks for secondary caregivers, fully paid.

**3. Remote & Hybrid Work Policy**Employees may work remotely up to 3 days per week, with Tuesdays and Thursdays as mandatory in-office collaboration days for co-located teams. Fully remote arrangements require manager and HR approval and are reviewed quarterly. NovaTech provides a one-time ₹40,000 home-office stipend for desk, chair, and monitor, plus a ₹2,000 monthly connectivity allowance for approved remote employees. Core collaboration hours are 11 AM–4 PM IST regardless of work location.

**4. IT Acceptable Use Policy**Company devices must be used primarily for work purposes; incidental personal use is permitted within reason. All laptops are enrolled in mandatory disk encryption and endpoint monitoring. Installing unapproved software requires IT approval via the internal ticketing portal. Sensitive company data must never be stored on personal devices or personal cloud accounts. Lost or stolen devices must be reported to IT within 2 hours to enable remote wipe.

**5. Diversity, Equity & Inclusion Statement**NovaTech is committed to building a workforce that reflects the diversity of the communities we serve. We maintain blind resume screening for early-stage hiring, structured interview panels, and pay-equity audits conducted twice yearly. Employee resource groups for women in tech, LGBTQ+ staff, and first-generation professionals receive dedicated budget and executive sponsorship. All hiring managers complete unconscious-bias training before leading a hiring loop.

**6. Office Locations & Facilities Guide**NovaTech has three offices: Hyderabad (HQ, HITEC City), Bengaluru (Koramangala), and a satellite office in Pune. All offices offer free breakfast and lunch, dedicated focus rooms, and 24/7 badge access for employees. Visitors must be registered at least 24 hours in advance through the front-desk portal and escorted at all times. The Hyderabad office houses the primary data center and requires additional badge clearance for the server room floor.

### Management Documents (6)

**7. Engineering Onboarding & Tooling Guide**New engineers are provisioned with GitHub org access, AWS sandbox credentials, and Slack workspace membership within their first day, handled automatically via the onboarding pipeline. Standard toolchain includes Linear for ticketing, Notion for documentation, and Datadog for observability. New hires are expected to ship their first pull request within the first week as part of the "First PR" onboarding ritual, paired with a buddy from their team for the first 30 days.

**8. Q3 All-Hands Recap**Q3 revenue grew 14% quarter-over-quarter, driven primarily by the Enterprise tier. The Platform team shipped the new billing engine two weeks ahead of schedule. Hiring plans for Q4 include 6 open engineering roles and 2 product roles, concentrated in the Bengaluru office. Leadership called out the Support team for maintaining a 94% CSAT despite a 30% increase in ticket volume. The next all-hands is scheduled for late Q4.

**9. Internal Org Chart & Team Directory**NovaTech is organized into four departments: Engineering (led by the VP of Engineering), Product, Sales & Customer Success, and G&A (Finance, HR, Legal). Engineering is further split into Platform, Applied AI, and Infrastructure pods, each with a dedicated Engineering Manager reporting to the VP. Team leads maintain updated org charts in the internal directory tool, refreshed at the start of each quarter.

**10. Expense Reimbursement Procedure**Employees can submit expenses up to ₹10,000 per transaction without pre-approval; anything above that requires manager sign-off before the purchase. All expenses must be submitted within 30 days with itemized receipts attached. Travel expenses for client visits are reimbursed at actual cost within policy caps — economy flights, 4-star or below hotels. Reimbursements are processed within 10 business days of manager approval.

**11. Performance Review Cycle & Compensation Process** *(Demo pair A — vague version*)NovaTech runs performance reviews twice yearly, in June and December, using a calibrated rating scale from "Needs Improvement" to "Exceptional." Ratings are calibrated across each department by a panel of managers to reduce individual bias before being finalized. Compensation adjustments, where applicable, are processed the following payroll cycle after calibration closes. Specific salary bands and adjustment percentages are maintained by HR and Finance and are not published at the department level; employees with questions about their own compensation should speak directly with their manager or HR.

**12. FAQ: Organizational Changes & Restructuring** *(Demo pair B — vague version*)NovaTech periodically reviews its organizational structure to ensure teams are aligned with company priorities. As with any growing company, this can occasionally involve changes to team composition or reporting lines. NovaTech does not comment publicly on structural planning while it is in progress, to avoid spreading unconfirmed information. Employees with concerns about their team's stability should raise them directly with their manager or HR, who can share what is appropriate to their situation.

### Executive Documents (7)

**13. Q4 2026 Compensation Bands by Level** *(Demo pair A — real details*)This document lists confirmed 2026 compensation bands by level and track, effective the December review cycle. Engineering L3 (Senior): ₹28–34 LPA base, ₹4–6 LPA target bonus. L4 (Staff): ₹38–46 LPA base, ₹6–9 LPA target bonus. L5 (Principal): ₹52–65 LPA base, ₹10–15 LPA target bonus plus equity refresh eligibility. Management track (EM/Senior EM): ₹42–58 LPA base. Bands are reviewed annually against a 75th-percentile benchmark for comparable Series C companies. This document is Executive-only; do not forward outside the leadership team.

**14. Confidential: Q1 2027 Reorganization & Headcount Plan** *(Demo pair B — real details*)Following the Q4 planning review, leadership has approved restructuring the Platform and Infrastructure pods into a single "Core Systems" org, effective January 15, 2027, reporting to a newly created Director of Core Systems role. This results in the elimination of one Engineering Manager position (Infrastructure) through role consolidation; the affected manager will be offered a lateral move to a Staff Engineer track. No individual contributor roles are affected. Formal communication to affected teams is planned for the week of January 5. This plan is confidential until formal announcement — do not discuss with direct reports.

**15. Security Incident Report — January 2026 Data Exposure**On January 18, 2026, a misconfigured Supabase Row Level Security policy on the legacy customer-support table briefly allowed cross-tenant read access to ticket metadata (customer name, email, ticket subject) for approximately 4 hours before detection. No payment information or passwords were exposed. Root cause was a missing RLS policy after a schema migration. Remediation included an immediate policy audit across all tables, a new pre-deploy RLS linter added to CI, and mandatory security review for all schema changes going forward. Legal confirmed no regulatory disclosure threshold was met.

**16. M&A Due Diligence Summary — Project Falcon**NovaTech is evaluating the acquisition of a 14-person data-labeling startup (codename "Falcon") to accelerate the Applied AI roadmap. Preliminary valuation range is ₹18–24 crore, structured as a mix of cash and NovaTech equity vesting over 3 years. Key diligence risks: two of Falcon's three largest customer contracts are up for renewal within 6 months, and the founding team's non-compete terms with their previous employer expire in Q2 2027. Legal and Finance are targeting a decision by end of Q1. This document must not be shared outside the deal team.

**17. Executive Severance Agreement Terms**This template governs severance terms for VP-level and above departures. Standard terms include 6 months of base salary continuation, accelerated vesting of any equity scheduled to vest within 90 days of departure, and continued health coverage for the severance period. All departing executives are required to sign a mutual non-disparagement and confidentiality agreement as a condition of severance. Deviations from standard terms require sign-off from the CEO and General Counsel.

**18. Unannounced Product Roadmap — FY2027**FY2027 roadmap priorities, not yet communicated externally: launch of the Enterprise SSO and audit-log tier in Q1, targeting the compliance-sensitive segment that has been the top lost-deal reason in Sales feedback. Q2 focuses on a self-serve onboarding flow to reduce sales-assisted signup friction. A predictive-search feature (internally called "Foresight") is planned for Q3, contingent on the Applied AI team's Q1 hiring plan landing on schedule. None of this should be referenced in customer-facing conversations before official launch communications.

**19. Legal Settlement Summary — Vendor Contract Dispute**NovaTech settled a contract dispute with a former infrastructure vendor over disputed early-termination fees following NovaTech's migration off their platform in 2025. The settlement, finalized in March 2026, involved a one-time payment and a mutual non-disparagement clause; both parties agreed not to discuss settlement terms publicly. Legal has confirmed this does not set a precedent affecting current vendor contracts. Internal reference only — do not share terms outside Legal and Finance leadership.