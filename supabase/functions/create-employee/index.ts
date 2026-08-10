// @ts-nocheck
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

interface CreateEmployeeRequest {
  name: string;
  email: string;
  clearance_tier: "all_staff" | "management" | "executive";
  role?: "employee" | "hr_admin";
}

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
      return new Response(JSON.stringify({ error: "Forbidden: Only HR admins can create accounts" }), {
        status: 403,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const { name, email, clearance_tier, role } = (await req.json()) as CreateEmployeeRequest;

    if (!name || !email || !clearance_tier) {
      return new Response(JSON.stringify({ error: "name, email, and clearance_tier are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    if (!["all_staff", "management", "executive"].includes(clearance_tier)) {
      return new Response(
        JSON.stringify({ error: "clearance_tier must be all_staff, management, or executive" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
        }
      );
    }

    const selectedRole = role === "hr_admin" ? "hr_admin" : "employee";

    // Use service role client to create user
    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Generate a random temporary password (12 chars, mixed case + digits)
    const tempPassword = Array.from({ length: 12 }, () => {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
      return chars.charAt(Math.floor(Math.random() * chars.length));
    }).join("");

    // Create the auth user
    const { data: authData, error: authError } = await serviceClient.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { name },
    });

    if (authError) {
      const msg = (authError.message || "").toLowerCase();
      const isDuplicate =
        (authError as any).status === 422 ||
        msg.includes("already") ||
        msg.includes("registered") ||
        msg.includes("exists");

      if (isDuplicate) {
        return new Response(
          JSON.stringify({ error: "An account with this email already exists." }),
          {
            status: 409,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
          }
        );
      }

      throw new Error(`Failed to create user: ${authError.message}`);
    }

    const newUserId = authData.user.id;

    // Generate a unique employee_id (EMP- prefix + timestamp + random suffix)
    const timestamp = Date.now().toString(36).slice(-6).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    const employeeId = `EMP-${timestamp}${random}`;

    // Create the profile (now including email)
    const { error: profileUpsertError } = await serviceClient.from("profiles").insert({
      id: newUserId,
      name,
      email,
      role: selectedRole,
      clearance_tier,
      employee_id: employeeId,
      is_active: true,
    });

    if (profileUpsertError) {
      // Clean up: delete the auth user if profile creation fails
      await serviceClient.auth.admin.deleteUser(newUserId);
      throw new Error(`Failed to create profile: ${profileUpsertError.message}`);
    }

    return new Response(
      JSON.stringify({
        user: {
          id: newUserId,
          email,
          name,
          role: selectedRole,
          clearance_tier,
          employee_id: employeeId,
        },
        temporary_password: tempPassword,
      }),
      {
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        },
      }
    );
  } catch (error) {
    console.error("create-employee error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
});
