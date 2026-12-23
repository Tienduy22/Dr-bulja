/** Public Dr Bulja contact endpoint. Email is sent server-side only. */
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";

export const prerender = false;

const MAX_BYTES = 12_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });

const plain = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max + 1) : "";

export const POST: APIRoute = async ({ request }) => {
  // Browsers submitting this form must be on the same website.
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return json({ ok: false, error: "Invalid request origin." }, 403);
  }
  if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) {
    return json({ ok: false, error: "Expected JSON request." }, 415);
  }
  if (Number(request.headers.get("content-length") || 0) > MAX_BYTES) {
    return json({ ok: false, error: "Message too large." }, 413);
  }

  let input: Record<string, unknown>;
  try {
    const source = await request.text();
    if (new TextEncoder().encode(source).length > MAX_BYTES) return json({ ok: false, error: "Message too large." }, 413);
    const parsed: unknown = JSON.parse(source);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid body");
    input = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "Invalid request body." }, 400);
  }

  // Invisible honeypot; bots should not be told why an apparently successful submit was dropped.
  if (plain(input.website, 200)) return json({ ok: true });

  const name = plain(input.name, 120);
  const email = plain(input.email, 160);
  const organisation = plain(input.organisation, 160);
  const phone = plain(input.phone, 40);
  const subject = plain(input.subject, 180);
  const message = plain(input.message, 5000);
  const emailNotifications = input.emailNotifications === true;
  if (
    !name || name.length > 120 || !EMAIL_RE.test(email) || email.length > 160 ||
    organisation.length > 160 || phone.length > 40 || !subject || subject.length > 180 ||
    message.length < 8 || message.length > 5000
  ) {
    return json({ ok: false, error: "Please provide valid contact details and a message." }, 400);
  }

  // Cloudflare Email Service binding. Sender MUST belong to a domain onboarded
  // in Cloudflare Email Service; never use the visitor's email as the sender.
  const bindings = env as unknown as {
    EMAIL?: {
      send: (message: {
        to: string;
        from: string | { email: string; name?: string };
        replyTo?: string;
        subject: string;
        text: string;
        html?: string;
      }) => Promise<{ messageId: string }>;
    };
    CONTACT_FROM_EMAIL?: string;
    CONTACT_TO_EMAIL?: string;
  };
  const sender = bindings.CONTACT_FROM_EMAIL?.trim();
  const recipient = bindings.CONTACT_TO_EMAIL?.trim();
  if (!bindings.EMAIL || !sender || !EMAIL_RE.test(sender) || !recipient || !EMAIL_RE.test(recipient)) {
    console.error("[contact] Missing EMAIL binding or valid CONTACT_FROM_EMAIL / CONTACT_TO_EMAIL");
    return json({ ok: false, error: "Email delivery is not configured yet. Please contact us by email." }, 503);
  }

  // Keep visitor-supplied input out of mail headers except the validated reply_to address.
  const body = [
    "New enquiry from Dr Bulja website", "",
    `Name: ${name}`,
    `Email: ${email}`,
    `Phone: ${phone || "Not supplied"}`,
    `Organisation: ${organisation || "Not supplied"}`,
    `Subject: ${subject}`,
    `Agreed to receive email notifications: ${emailNotifications ? "Yes" : "No"}`,
    "", "Message:", message,
  ].join("\n");

  // Email-client-friendly HTML: inline styles + table layout (works in Gmail/Outlook).
  // Always escape visitor input before placing it into HTML.
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;", "'": "&#39;",
  })[char] ?? char);
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeOrganisation = escapeHtml(organisation || "Not supplied");
  const safePhone = escapeHtml(phone || "Not supplied");
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message).replace(/\r\n?|\n/g, "<br>");
  const safeNotifications = emailNotifications ? "Yes" : "No";
  const row = (label: string, value: string) => `
    <tr>
      <td style="padding:13px 18px;border-bottom:1px solid #eee5dc;width:33%;color:#6f6861;font-size:13px;vertical-align:top;font-weight:600;">${label}</td>
      <td style="padding:13px 18px;border-bottom:1px solid #eee5dc;color:#201b17;font-size:14px;vertical-align:top;overflow-wrap:anywhere;">${value}</td>
    </tr>`;
  const html = `<!doctype html>
  <html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
  <body style="margin:0;padding:0;background:#f4f0e9;font-family:Arial,Helvetica,sans-serif;color:#201b17;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f4f0e9;"><tr><td align="center" style="padding:32px 12px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e8dace;border-radius:14px;overflow:hidden;">
        <tr><td style="background:#141313;padding:26px 30px;border-bottom:4px solid #f6a544;">
          <div style="font-size:23px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">Dr <span style="color:#f6a544;">Bulja</span></div>
          <div style="padding-top:19px;color:#f6a544;letter-spacing:1.5px;font-size:11px;font-weight:700;text-transform:uppercase;">Website contact form</div>
          <div style="padding-top:7px;color:#ffffff;font-size:25px;line-height:1.3;font-weight:700;">New Contact Enquiry</div>
        </td></tr>
        <tr><td style="padding:28px 28px 10px;">
          <p style="margin:0 0 20px;color:#655c54;font-size:14px;line-height:1.6;">A visitor has submitted an enquiry through the Dr Bulja website.</p>
          <div style="color:#ae661e;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;margin:0 0 10px;">Contact details</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eee5dc;border-radius:10px;border-collapse:separate;border-spacing:0;">
            ${row("Name", safeName)}
            ${row("Email", `<a href="mailto:${safeEmail}" style="color:#b56818;text-decoration:underline;">${safeEmail}</a>`)}
            ${row("Phone", safePhone)}
            ${row("Organisation", safeOrganisation)}
            ${row("Subject", safeSubject)}
          </table>
          <div style="margin:26px 0 10px;color:#ae661e;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">Message</div>
          <div style="padding:19px 20px;border:1px solid #e9d8c6;border-left:4px solid #f6a544;border-radius:8px;background:#fffaf4;color:#2a241f;font-size:14px;line-height:1.7;overflow-wrap:anywhere;">${safeMessage}</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:21px 0 6px;"><tr>
            <td style="font-size:13px;color:#655c54;line-height:1.6;">Agreed to receive email notifications</td>
            <td align="right"><span style="display:inline-block;background:${emailNotifications ? "#e9f6ed" : "#f1efec"};color:${emailNotifications ? "#246f3b" : "#655c54"};border-radius:20px;padding:5px 12px;font-size:12px;font-weight:700;">${safeNotifications}</span></td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:18px 28px 24px;color:#8b8177;font-size:12px;line-height:1.6;border-top:1px solid #eee5dc;">This email was generated automatically by the Dr Bulja contact form.<br>Reply directly to this email to respond to ${safeName}.</td></tr>
      </table>
    </td></tr></table>
  </body></html>`;

  try {
    await bindings.EMAIL.send({
      to: recipient,
      from: { email: sender, name: "Dr Bulja Website" },
      replyTo: email,
      subject: `[Dr Bulja enquiry] ${subject.replace(/[\r\n]+/g, " ")}`,
      text: body,
      html,
    });
    return json({ ok: true });
  } catch (error) {
    const emailError = error as { code?: string; message?: string } | null;
    // Do not return raw Cloudflare errors (may contain private account data).
    console.error("[contact] Cloudflare Email Sending failed", emailError?.code ?? "UNKNOWN", emailError?.message ?? "unknown error");
    if (emailError?.code === "E_RATE_LIMIT_EXCEEDED" || emailError?.code === "E_DAILY_LIMIT_EXCEEDED") {
      return json({ ok: false, error: "Email sending is temporarily limited. Please try again later." }, 429);
    }
    return json({ ok: false, error: "Could not deliver your message. Please try again or email us directly." }, 502);
  }
};

export const GET: APIRoute = () => json({ ok: false, error: "Method not allowed." }, 405);
