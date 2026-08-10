// @ts-nocheck
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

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

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    // Verify JWT
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser(jwt);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    // Check if user is HR admin
    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || !profile || profile.role !== "hr_admin") {
      return new Response(JSON.stringify({ error: "Forbidden: Only HR admins can delete accounts" }), {
        status: 403,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const { id: targetUserId } = await req.json();
    if (!targetUserId) {
      return new Response(JSON.stringify({ error: "id is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Step 1: Clean up related records (child rows)
    const cleanupOps = [
      serviceClient.from("access_requests").delete().eq("employee_id", targetUserId),
      serviceClient.from("access_requests").update({ reviewed_by: null }).eq("reviewed_by", targetUserId),
      serviceClient.from("audit_log").delete().eq("employee_id", targetUserId),
      serviceClient.from("audit_log").update({ performed_by: null }).eq("performed_by", targetUserId),
      serviceClient.from("notifications").delete().eq("user_id", targetUserId),
      serviceClient.from("chat_messages").delete().eq("employee_id", targetUserId),
      serviceClient.from("chat_sessions").delete().eq("employee_id", targetUserId),
      serviceClient.from("documents").update({ created_by: null }).eq("created_by", targetUserId),
    ];

    const cleanupResults = await Promise.all(cleanupOps);
    const cleanupErrors = cleanupResults.filter((r) => r.error).map((r) => r.error!.message);
    if (cleanupErrors.length > 0) {
      return new Response(
        JSON.stringify({ error: "Failed to clean up related records: " + cleanupErrors.join("; ") }),
        {
          status: 500,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        }
      );
    }

    // Step 2: Delete the profile
    const { error: deleteProfileError } = await serviceClient
      .from("profiles")
      .delete()
      .eq("id", targetUserId);

    if (deleteProfileError) {
      return new Response(JSON.stringify({ error: deleteProfileError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    // Step 3: Delete the auth user (frees up the email for reuse)
    const { error: deleteAuthError } = await serviceClient.auth.admin.deleteUser(targetUserId);
    if (deleteAuthError) {
      // Non-critical — profile is gone; log and continue
      console.error("delete-employee: auth user deletion failed:", deleteAuthError.message);
    }

    return new Response(
      JSON.stringify({ success: true, message: "Employee account deleted" }),
      {
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        },
      }
    );
  } catch (error) {
    console.error("delete-employee error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
});
