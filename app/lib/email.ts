import { Resend } from "resend";

const resendApiKey = process.env.RESEND_API_KEY;
const resend = resendApiKey ? new Resend(resendApiKey) : null;

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const EMAIL_FROM = process.env.EMAIL_FROM || "FBM <noreply@freedombaptistmission.org>";

export interface EventRegistrationEmailData {
  participantName: string;
  participantEmail: string;
  eventTitle: string;
  country: string;
  countryName?: string | null;
  amount: number;
  currency: string;
}

export async function sendEventRegistrationEmail(
  data: EventRegistrationEmailData,
): Promise<{ ok: boolean; error?: string }> {
  const {
    participantName,
    participantEmail,
    eventTitle,
    country,
    countryName,
    amount,
    currency,
  } = data;

  const feeLabel = `${currency} ${amount.toLocaleString()}`;
  const paymentUrl = `${APP_URL}/support-us`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FBM Event Registration Received</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#003d7a,#0055b8);padding:32px 40px;text-align:center;">
              <img src="${APP_URL}/fbm-logo.PNG" alt="FBM Logo" width="64" height="64" style="border-radius:12px;margin-bottom:12px;" />
              <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:800;letter-spacing:-0.02em;">Freedom Baptist Mission</h1>
              <p style="margin:4px 0 0;color:#FFD966;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.18em;">Event Registration Received</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              <p style="margin:0 0 16px;font-size:16px;color:#1e293b;line-height:1.6;">
                Hello ${participantName},
              </p>
              <p style="margin:0 0 24px;font-size:16px;color:#1e293b;line-height:1.6;">
                Thank you for registering for <strong>${eventTitle}</strong>. Your event registration has been successfully received. We are delighted that you will be joining us.
              </p>

              <h2 style="margin:0 0 12px;font-size:16px;font-weight:800;color:#003d7a;text-transform:uppercase;letter-spacing:0.12em;">Your Registration Details</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;border-radius:12px;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <p style="margin:0 0 8px;font-size:14px;color:#475569;"><strong style="color:#003d7a;">Event:</strong> ${eventTitle}</p>
                    <p style="margin:0 0 8px;font-size:14px;color:#475569;"><strong style="color:#003d7a;">Participant:</strong> ${participantName}</p>
                    <p style="margin:0 0 8px;font-size:14px;color:#475569;"><strong style="color:#003d7a;">Country:</strong> ${countryName || country}</p>
                    <p style="margin:0;font-size:14px;color:#475569;"><strong style="color:#003d7a;">Registration Fee:</strong> ${feeLabel}</p>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 24px;font-size:16px;color:#1e293b;line-height:1.6;">
                To complete your registration, please review the available payment instructions on our website.
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding:8px 0 24px;">
                    <a href="${paymentUrl}" style="display:inline-block;background-color:#16a34a;color:#ffffff;font-size:14px;font-weight:800;text-transform:uppercase;letter-spacing:0.12em;padding:14px 32px;border-radius:12px;text-decoration:none;">Proceed to Payment</a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 8px;font-size:16px;color:#1e293b;line-height:1.6;">
                We look forward to welcoming you!
              </p>
              <p style="margin:0;font-size:16px;color:#1e293b;line-height:1.6;">
                Warm regards,<br />
                <strong>Freedom Baptist Mission</strong>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color:#f1f5f9;padding:20px 40px;text-align:center;">
              <p style="margin:0;font-size:11px;color:#64748b;">
                &copy; ${new Date().getFullYear()} Freedom Baptist Mission. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  try {
    if (!resend) {
      console.error("Resend API key not configured. Skipping email.");
      return { ok: false, error: "Email service not configured" };
    }

    const { error } = await resend.emails.send({
      from: EMAIL_FROM,
      to: participantEmail,
      subject: "FBM Event Registration Received – Payment Instructions",
      html,
    });

    if (error) {
      console.error("Resend email error:", error);
      return { ok: false, error: error.message };
    }

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown email error";
    console.error("Resend email exception:", message);
    return { ok: false, error: message };
  }
}
