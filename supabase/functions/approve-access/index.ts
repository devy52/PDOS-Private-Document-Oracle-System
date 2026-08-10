// @ts-nocheck
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

interface ApproveAccessRequest {
  request_id: string;
  action: "approved" | "denied" | "revoked";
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

    // Verify caller is hr_admin
    const { data: profile } = await supabaseClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile || profile.role !== "hr_admin") {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    // NOTE: reviewed_by is NOT read from the client — always use the verified caller's own user.id
    const { request_id, action } = (await req.json()) as ApproveAccessRequest;

    if (!request_id || !action) {
      return new Response(JSON.stringify({ error: "request_id and action are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (!["approved", "denied", "revoked"].includes(action)) {
      return new Response(JSON.stringify({ error: "action must be 'approved', 'denied', or 'revoked'" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Fetch the access request to get details
    const { data: accessRequest, error: fetchError } = await serviceClient
      .from("access_requests")
      .select("*, documents!access_requests_document_id_fkey(clearance_tier, project_name), profiles!access_requests_employee_id_fkey(clearance_tier, name)")
      .eq("id", request_id)
      .single();

    if (fetchError || !accessRequest) {
      throw new Error("Access request not found");
    }

    // Update the access request status — reviewed_by always from JWT, never from client
    const { error: updateError } = await serviceClient
      .from("access_requests")
      .update({
        status: action,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", request_id);

    if (updateError) {
      throw new Error(`Failed to update request: ${updateError.message}`);
    }

    // Log to audit trail
    const { error: auditError } = await serviceClient.from("audit_log").insert({
      employee_id: (accessRequest as any).employee_id,
      document_id: (accessRequest as any).document_id,
      clearance_tier: (accessRequest as any).documents?.clearance_tier || "",
      employee_clearance: (accessRequest as any).profiles?.clearance_tier || "",
      action,
      performed_by: user.id,
    });

    if (auditError) {
      console.error("Audit log error:", auditError);
    }

    // Create notification for the employee
    const employeeId = (accessRequest as any).employee_id;
    const docName = (accessRequest as any).documents?.project_name || "a document";

    let notificationTitle: string;
    let notificationMessage: string;
    let notificationType: string;

    if (action === "revoked") {
      notificationTitle = "Access Revoked";
      notificationMessage = `Your access to "${docName}" has been revoked by an administrator.`;
      notificationType = "access_denied";
    } else if (action === "approved") {
      notificationTitle = "Access Approved ✨";
      notificationMessage = `Your request to access "${docName}" has been approved. You can now query this document.`;
      notificationType = "access_approved";
    } else {
      notificationTitle = "Access Denied";
      notificationMessage = `Your request to access "${docName}" has been denied.`;
      notificationType = "access_denied";
    }

    const { error: notifError } = await serviceClient.from("notifications").insert({
      user_id: employeeId,
      title: notificationTitle,
      message: notificationMessage,
      type: notificationType,
      related_request_id: request_id,
    });

    if (notifError) {
      console.error("Notification insert error:", notifError);
    }

    return new Response(
      JSON.stringify({ success: true, status: action }),
      {
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        },
      }
    );
  } catch (error) {
    console.error("approve-access error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
});
