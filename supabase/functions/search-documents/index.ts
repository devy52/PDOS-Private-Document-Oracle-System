// @ts-nocheck
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const CLEARANCE_HIERARCHY: Record<string, number> = {
  all_staff: 0,
  management: 1,
  executive: 2,
};

interface SearchRequest {
  query: string;
  document_id?: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const jwt = authHeader.replace("Bearer ", "");

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(jwt);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("clearance_tier, role, name")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      return new Response(JSON.stringify({ error: "Profile not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const { query, document_id } = (await req.json()) as SearchRequest;
    if (!query || typeof query !== "string" || query.trim().length === 0) {
      return new Response(JSON.stringify({ error: "Query is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const FIREWORKS_API_KEY = Deno.env.get("FIREWORKS_API_KEY");
    if (!FIREWORKS_API_KEY) {
      throw new Error("Fireworks API key not configured");
    }

    const FIREWORKS_CHAT_MODEL = Deno.env.get("FIREWORKS_CHAT_MODEL") ??
      "accounts/fireworks/models/gpt-oss-120b";

    // --- Step 1: Generate embedding of the query ---
    let queryEmbedding: number[] | null = null;
    try {
      const embedResponse = await fetch("https://api.fireworks.ai/inference/v1/embeddings", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${FIREWORKS_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "fireworks/qwen3-embedding-8b",
          input: query.trim(),
          dimensions: 768,
        }),
      });

      if (embedResponse.ok) {
        const embedData = await embedResponse.json();
        queryEmbedding = embedData.data[0].embedding as number[];
      } else {
        const errBody = await embedResponse.text();
        console.error("Embedding API error:", embedResponse.status, errBody);
      }
    } catch (embedErr) {
      console.error("Embedding request failed:", embedErr);
    }

    if (!queryEmbedding) {
      try {
        const sanitized = query.trim().replace(/[^\w\s?!.,:;@#$%^&*()\[\]{}<>\/\\|=+\-'\"]/g, " ").substring(0, 500);
        const retryResponse = await fetch("https://api.fireworks.ai/inference/v1/embeddings", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${FIREWORKS_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "fireworks/qwen3-embedding-8b",
            input: sanitized || "query",
            dimensions: 768,
          }),
        });

        if (retryResponse.ok) {
          const retryData = await retryResponse.json();
          queryEmbedding = retryData.data[0].embedding as number[];
        }
      } catch (retryErr) {
        console.error("Embedding retry failed:", retryErr);
      }
    }

    if (!queryEmbedding) {
      return new Response(
        JSON.stringify({ type: "no_results", message: "No document info found." }),
        { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } }
      );
    }

    // --- Step 2: Get user's clearance level ---
    const userClearanceLevel = CLEARANCE_HIERARCHY[profile.clearance_tier] ?? 0;
    const accessibleTiers = Object.entries(CLEARANCE_HIERARCHY)
      .filter(([_, level]) => level <= userClearanceLevel)
      .map(([tier]) => tier);

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: grants, error: grantsError } = await serviceClient
      .from("access_requests")
      .select("document_id")
      .eq("employee_id", user.id)
      .eq("status", "approved");

    if (grantsError) console.error("access_requests lookup error:", grantsError);
    const grantedDocIds = new Set((grants || []).map((g: any) => g.document_id));

    const isAccessible = (doc: any) => {
      const docId = doc.parent_doc_id || doc.id;
      return accessibleTiers.includes(doc.clearance_tier) || grantedDocIds.has(docId);
    };

    // --- Step 3: Hybrid retrieval (vector + full-text, RRF-fused) ---
    const targetDocId = document_id || null;

    const { data: fusedResults, error: fusedError } = await serviceClient.rpc(
      "hybrid_search_documents",
      { query_embedding: queryEmbedding, query_text: query.trim(), match_count: 20 }
    );

    if (fusedError) console.error("hybrid_search_documents error:", fusedError);

    const candidates = (fusedResults || []).filter((doc: any) => {
      if (!targetDocId) return true;
      return doc.parent_doc_id === targetDocId || doc.id === targetDocId;
    });

    if (candidates.length === 0) {
      return new Response(
        JSON.stringify({ type: "no_results", message: "No document info found." }),
        { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } }
      );
    }

    // --- Step 4: Separate accessible vs blocked results ---
    const accessibleResults = candidates.filter(isAccessible);
    const blockedResults = candidates.filter((doc: any) => !isAccessible(doc));

    // All results require higher clearance
    if (accessibleResults.length === 0 && blockedResults.length > 0) {
      const restrictedSources = blockedResults.slice(0, 3).map((d: any) => ({
        id: d.parent_doc_id || d.id,
        project_name: d.project_name,
        description: d.description,
        required_clearance: d.clearance_tier,
      }));
      return new Response(
        JSON.stringify({
          type: "access_required",
          restricted_sources: restrictedSources,
          message: `The information you're looking for requires higher clearance.`,
        }),
        { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } }
      );
    }

    // No accessible results found — shouldn't reach here if candidates.length > 0
    if (accessibleResults.length === 0) {
      return new Response(
        JSON.stringify({ type: "no_results", message: "No document info found." }),
        { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } }
      );
    }

    // --- Step 5: Generate answer from accessible results, with numbered citations ---
    const topAccessible = accessibleResults.slice(0, 5);
    const contextChunks = topAccessible
      .map((doc: any, i: number) => `[${i + 1}] ${doc.project_name}\n${doc.text_content}`)
      .join("\n\n---\n\n");
    const sourcesList = topAccessible
      .map((doc: any, i: number) => `[${i + 1}] ${doc.project_name}`)
      .join("\n");

    const chatResponse = await fetch(
      "https://api.fireworks.ai/inference/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${FIREWORKS_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: FIREWORKS_CHAT_MODEL,
          messages: [
            {
              role: "system",
              content: `You are an enterprise document search assistant. Your job is to answer the user's question based ONLY on the provided document excerpts below.

RULES:
1. If the excerpts contain relevant information, answer concisely using bracketed citations [1], [2] etc. immediately after the relevant claim, numbered in the same order as the provided sources.
2. When multiple sources support one claim, cite them together like [1][2].
3. If the excerpts do NOT contain information relevant to the question, say: 'I couldn't find any documents matching your query.'
4. NEVER make up information or answer from general knowledge.
5. NEVER mention documents that were not provided in the context.
6. Be concise — 2-3 sentences max unless more detail is needed.
7. For lists of multiple items (dates, figures, named things), use bullet points (lines starting with "- ").
8. Bold key terms and numbers using **double asterisks**.
9. Do NOT include a separate "Sources" section in your answer — the citations are sufficient inline.

SOURCES:
${sourcesList}`,
            },
            { role: "user", content: `Context:\n${contextChunks}\n\nQuestion: ${query}` },
          ],
          temperature: 0.1,
          max_tokens: 500,
        }),
      }
    );

    if (!chatResponse.ok) {
      const errBody = await chatResponse.text();
      console.error("Chat completion error:", chatResponse.status, errBody);
      throw new Error("Failed to generate answer");
    }

    const chatData = await chatResponse.json();
    const answer = chatData.choices[0].message.content;

    const sources = topAccessible.map((doc: any) => ({
      id: doc.parent_doc_id || doc.id,
      project_name: doc.project_name,
      clearance_tier: doc.clearance_tier,
    }));

    const response: any = { type: "answer", answer, sources };

    // If blocked results also exist, let the user know what's restricted
    if (blockedResults.length > 0) {
      const restrictedSources = blockedResults.slice(0, 3).map((d: any) => ({
        id: d.parent_doc_id || d.id,
        project_name: d.project_name,
        description: d.description,
        required_clearance: d.clearance_tier,
      }));
      response.restricted_sources = restrictedSources;
    }

    return new Response(JSON.stringify(response), {
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  } catch (error) {
    console.error("search-documents error:", error.message);
    return new Response(
      JSON.stringify({ type: "no_results", message: "No document info found." }),
      { status: 200, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } }
    );
  }
});