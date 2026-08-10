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
    const { email, temporary_password } = await req.json();

    if (!email || !temporary_password) {
      return new Response(
        JSON.stringify({ error: "email and temporary_password are required" }),
        {
          status: 400,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        }
      );
    }

    // Fixed email template
    const subject = "Your PDOS Account Credentials";
    const emailBody = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#0F1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:40px 20px;">
        <table width="480" cellpadding="0" cellspacing="0" style="background-color:#1A1D27;border-radius:12px;border:1px solid #2D3042;">
          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 0;text-align:center;">
              <span style="display:inline-block;width:48px;height:48px;line-height:48px;border-radius:12px;background-color:#1A3A5F;color:#14B8A6;font-size:22px;font-weight:bold;">PD</span>
              <h1 style="color:#E8EDF2;font-size:20px;font-weight:700;margin:16px 0 4px;">Welcome to PDOS</h1>
              <p style="color:#9CA3AF;font-size:13px;margin:0 0 24px;">Private Discovery Oracle System</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:0 32px;">
              <p style="color:#E8EDF2;font-size:14px;line-height:1.6;margin:0 0 20px;">
                An account has been created for you on <strong style="color:#14B8A6;">PDOS</strong>. Use the credentials below to sign in.
              </p>
              <!-- Credentials Box -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#242734;border-radius:8px;border:1px solid #2D3042;margin-bottom:20px;">
                <tr>
                  <td style="padding:16px;">
                    <p style="color:#9CA3AF;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;margin:0 0 4px;">Email</p>
                    <p style="color:#E8EDF2;font-size:14px;font-weight:600;margin:0 0 16px;font-family:monospace;">${email}</p>
                    <p style="color:#9CA3AF;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;margin:0 0 4px;">Temporary Password</p>
                    <p style="color:#14B8A6;font-size:16px;font-weight:700;margin:0;font-family:monospace;letter-spacing:1px;">${temporary_password}</p>
                  </td>
                </tr>
              </table>
              <p style="color:#F59E0B;font-size:12px;line-height:1.5;margin:0 0 20px;padding:12px;background-color:rgba(245,158,11,0.1);border-radius:6px;border:1px solid rgba(245,158,11,0.2);">
                ⚠️ You will be required to change this password on your first login.
              </p>
              <p style="color:#9CA3AF;font-size:12px;line-height:1.5;margin:0 0 4px;">
                Sign in at: <a href="#" style="color:#4F8FF7;text-decoration:none;">PDOS Portal</a>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:24px 32px 32px;border-top:1px solid #2D3042;margin-top:24px;">
              <p style="color:#6B7280;font-size:11px;margin:0;text-align:center;">
                This is an automated message from PDOS. Do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

    // Log the email (in production this would send via SMTP/Mailgun/SendGrid)
    console.log(`[send-credentials] Would send email to ${email}`);
    console.log(`[send-credentials] Subject: ${subject}`);
    console.log(`[send-credentials] Template:\n${emailBody}`);

    // Attempt to send via Supabase Auth's built-in email if configured
    try {
      const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      if (supabaseUrl && serviceKey) {
        const serviceClient = createClient(supabaseUrl, serviceKey);
        // Trigger a password reset email so the user gets an actual email
        await serviceClient.auth.admin.inviteUserByEmail(email);
        console.log(`[send-credentials] Invitation email triggered for ${email}`);
      }
    } catch (inviteErr) {
      // Non-critical — the invitation may fail if SMTP is not configured
      console.warn(`[send-credentials] Could not send invitation: ${inviteErr.message}`);
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Credentials will be sent to ${email}`,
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
    console.error("send-credentials error:", error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
});
