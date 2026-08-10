// @ts-nocheck
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const BATCH_SIZE = 5;

serve(async (req: Request) => {
  // CORS preflight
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

    // Verify caller is authenticated and is an HR admin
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

    // Check profile for hr_admin role
    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      return new Response(JSON.stringify({ error: "Profile not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (profile.role !== "hr_admin") {
      return new Response(JSON.stringify({ error: "Forbidden: HR admin role required" }), {
        status: 403,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const FIREWORKS_API_KEY = Deno.env.get("FIREWORKS_API_KEY");
    if (!FIREWORKS_API_KEY) {
      throw new Error("Fireworks API key not configured");
    }

    // Use service role client for DB access (bypasses RLS — batch admin operation)
    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Fetch documents that need embedding (embedding is NULL OR last_embedded_at is NULL)
    const { data: documents, error: fetchError } = await serviceClient
      .from("documents")
      .select("id, text_content, project_name")
      .filter("embedding", "is", "null")
      .or("last_embedded_at.is.null");

    if (fetchError) {
      console.error("Failed to fetch documents:", fetchError);
      throw new Error("Failed to fetch documents from database");
    }

    if (!documents || documents.length === 0) {
      return new Response(JSON.stringify({ total: 0, succeeded: 0, failed: 0, errors: [] }), {
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        },
      });
    }

    const total = documents.length;
    let succeeded = 0;
    let failed = 0;
    const errors: string[] = [];

    // Process in batches of BATCH_SIZE
    for (let i = 0; i < documents.length; i += BATCH_SIZE) {
      const batch = documents.slice(i, i + BATCH_SIZE);

      // Process each document in the batch concurrently
      const results = await Promise.allSettled(
        batch.map(async (doc) => {
          const text = doc.text_content?.trim();
          if (!text || text.length === 0) {
            // Empty content — just mark as embedded with empty vector
            await serviceClient
              .from("documents")
              .update({
                embedding: new Array(768).fill(0),
                last_embedded_at: new Date().toISOString(),
              })
              .eq("id", doc.id);
            return;
          }

          const response = await fetch("https://api.fireworks.ai/inference/v1/embeddings", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${FIREWORKS_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "fireworks/qwen3-embedding-8b",
              input: text,
              dimensions: 768,
            }),
          });

          if (!response.ok) {
            const errBody = await response.text();
            throw new Error(`Fireworks API error (${response.status}): ${errBody.substring(0, 200)}`);
          }

          const data = await response.json();
          const embedding: number[] = data.data[0].embedding;

          const { error: updateError } = await serviceClient
            .from("documents")
            .update({
              embedding,
              last_embedded_at: new Date().toISOString(),
            })
            .eq("id", doc.id);

          if (updateError) {
            throw new Error(`DB update error: ${updateError.message}`);
          }
        })
      );

      for (const result of results) {
        if (result.status === "fulfilled") {
          succeeded++;
        } else {
          failed++;
          errors.push(result.reason?.message || "Unknown error");
        }
      }
    }

    return new Response(
      JSON.stringify({ total, succeeded, failed, errors: errors.slice(0, 20) }),
      {
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        },
      }
    );
  } catch (error) {
    console.error("re-embed-documents error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
});
