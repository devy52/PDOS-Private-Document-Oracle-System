# Reranker Removal — Approach 1

## Description
Remove the `fireworks/qwen3-reranker-8b` reranker step and its associated `RELEVANCE_FLOOR` scoring gate from the `search-documents` Edge Function. After removal, the answer LLM receives more context chunks (top 5 accessible, up from 3), and hybrid search (RRF-fused vector + full-text) serves as the sole relevance signal.

## Problem Being Solved
The reranker's relevance score (0.0–1.0) combined with the `RELEVANCE_FLOOR = 0.3` gate creates a false-negative failure mode: hybrid search correctly identifies relevant documents, but the reranker assigns them scores slightly below 0.3 (e.g. 0.25), causing the function to return "no results" even though the answer LLM would have answered correctly given the same context.

This is a well-known issue with two-stage ranker-then-gate architectures — the reranker distills a rich semantic match into a single scalar, then a hard threshold on that scalar discards borderline-but-valid matches.

## Goals
- Eliminate false-negative "no results" responses for queries that hybrid search already found relevant documents for
- Reduce latency by ~300–800ms per query (remove one API round-trip)
- Reduce per-query cost by eliminating reranker token usage
- Simplify the search pipeline and make relevance logic easier to reason about
- Increase LLM context from 3 to 5 accessible chunks for better answer quality

## User Stories
- As an **employee**, I want search to never tell me "no results" when my document actually contains the answer, so I can trust the system.
- As an **HR admin**, I want employees to find what they need without false negatives, so support requests decrease.

## User Flows

### Search (modified flow)
1. Employee asks a question in chat → calls `search-documents` Edge Function
2. Query is embedded with `fireworks/qwen3-embedding-8b` (768-d)
3. `hybrid_search_documents` RPC returns 20 RRF-fused results (unchanged)
4. **Reranker step removed** — no call to `/inference/v1/rerank`
5. Results split into accessible vs blocked based on user's clearance + granted access
6. **No RELEVANCE_FLOOR gating** — if accessible results exist, they are relevant by definition (hybrid search confirmed the match)
7. Top 5 accessible chunks sent as context to the answer LLM
8. If no accessible results but blocked results exist → return "access required"
9. If both accessible and blocked results exist → generate answer from accessible, attach restricted_sources field

## Design & UX
- **No visible UI changes** — the fix is entirely in search quality
- Users who previously saw "no results" for valid queries will now see answers
- No new UI components needed

## Integrations

### Fireworks AI
- **Removed**: `fireworks/qwen3-reranker-8b` — no longer called
- **Unchanged**: `fireworks/qwen3-embedding-8b` for embedding queries
- **Unchanged**: `accounts/fireworks/models/gpt-oss-120b` for answer generation
- **Credentials**: `FIREWORKS_API_KEY` reused as-is; no new secrets needed

## Acceptance Criteria

### Correctness
1. Query that returns hybrid search results ≥1 accessible → always returns an `"answer"` response (was: could return `"no_results"` if reranker score < 0.3)
2. Query that returns hybrid search results with 0 accessible + ≥1 blocked → always returns `"access_required"` (unchanged behavior)
3. Query that returns 0 hybrid search results → returns `"no_results"` (unchanged)
4. Reranker score field (`relevance_score`) no longer appears in any response
5. Access control (clearance tier filtering + granted access requests) is completely unaffected — the split into accessible vs blocked still happens before the relevance gate

### Performance
6. Each search makes exactly 2 Fireworks API calls (embedding + chat) instead of 3
7. Response latency is reduced by approximately the reranker round-trip time (300–800ms)

### Safety
8. Answer LLM receives top 5 accessible chunks (up from 3), ordered by hybrid search RRF score descending
9. Blocked results that are top-ranked by hybrid search are still surfaced as `restricted_sources` so users know information exists behind higher clearance

## Out of Scope
- Changing the embedding model (already upgraded to qwen3-embedding-8b)
- Changing the answer LLM (stays gpt-oss-120b)
- Changing chunking strategy
- Changing the RRF fusion constant in `hybrid_search_documents` SQL function (deferred — would be a separate DB migration)
- Any UI changes

## Open Questions
- None resolved. The approach is fully specified.

## Implementation Notes

### Changes to `search-documents` Edge Function
The following sections of the current code are removed or modified:

**Removed entirely** (~40 lines):
1. Reranker fetch block — the `POST /inference/v1/rerank` call and its response handling
2. `hasRerankScores` boolean — no longer defined or used
3. `RELEVANCE_FLOOR = 0.3` constant
4. All `relevance_score >= RELEVANCE_FLOOR` comparisons in the response-type branching logic

**Modified** (~10 lines changed):
1. Accessible/blocked relevance check after splitting:
   - **Before**: `accessibleIsRelevant = hasRerankScores ? bestAccessible.relevance_score >= RELEVANCE_FLOOR : !!bestAccessible`
   - **After**: `accessibleIsRelevant = accessibleResults.length > 0`
   - **Before**: `blockedIsRelevant = hasRerankScores ? bestBlocked.relevance_score >= RELEVANCE_FLOOR : bestBlocked && (!bestAccessible || searchResults[0] === bestBlocked)`
   - **After**: `blockedIsRelevant = blockedResults.length > 0`
2. Context chunks sent to LLM:
   - **Before**: `const topAccessible = accessibleResults.slice(0, 3);`
   - **After**: `const topAccessible = accessibleResults.slice(0, 5);`

**Unchanged**:
- Embedding step (Fireworks call for query embedding)
- Hybrid search RPC call
- Access control logic (clearance tier + access_requests grants)
- LLM chat completion call
- ALL-blocked early return pattern (still checks if `accessibleResults.length === 0 && blockedResults.length > 0`)
- `restricted_sources` attachment to answer responses

### Migration steps
1. Edit `search-documents` Edge Function source to apply the changes above
2. Deploy the updated function
3. Test with queries that previously triggered the false-negative scenario
4. Monitor logs for 24 hours to confirm no regression