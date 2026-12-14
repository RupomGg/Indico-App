import { escapeHtml } from "../../lib/email.js";
import { PASSWORD_RULE } from "../../lib/password.js";

/**
 * The two pages opened from an email link (mainnet-launch A4). The token is never written into the
 * page: the reset form reads it from the address bar. The address holds the token, so the page is
 * never cached and sends no referrer.
 */
export const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; " +
    "form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
};

function page(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:48px auto;padding:0 16px;color:#1e1b2e}
h1{font-size:22px}input,button{display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:10px;font-size:16px}
button{background:#6b2fa3;color:#fff;border:0;border-radius:6px}#msg{min-height:1.5em}.err{color:#b00020}.ok{color:#1b7a3a}</style>
</head><body><h1>${escapeHtml(title)}</h1>${body}</body></html>`;
}

export function verifiedPage(): string {
  return page("Email verified", "<p>Your email is verified. You can go back to the app and log in.</p>");
}

export function verifyFailedPage(): string {
  return page(
    "Link not valid",
    "<p>This verification link is invalid or has expired. In the app, ask for a new verification email.</p>"
  );
}

export function resetFormPage(): string {
  return page(
    "Choose a new password",
    `<form id="f" novalidate>
<input type="password" id="p1" placeholder="New password" autocomplete="new-password" required>
<input type="password" id="p2" placeholder="New password again" autocomplete="new-password" required>
<p>${escapeHtml(PASSWORD_RULE)}</p>
<button type="submit">Save new password</button>
</form>
<p id="msg" role="status"></p>
<script>
document.getElementById("f").addEventListener("submit", async function (e) {
  e.preventDefault();
  var msg = document.getElementById("msg");
  var p1 = document.getElementById("p1").value, p2 = document.getElementById("p2").value;
  msg.className = "err";
  if (p1 !== p2) { msg.textContent = "The two passwords are not the same."; return; }
  var parts = location.pathname.split("/");
  var token = decodeURIComponent(parts[parts.length - 1] || "");
  parts[parts.length - 1] = "confirm";
  try {
    var res = await fetch(parts.join("/"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: token, newPassword: p1 })
    });
    var body = await res.json().catch(function () { return {}; });
    if (res.ok) {
      document.getElementById("f").remove();
      msg.className = "ok";
      msg.textContent = "Your password is changed. Go back to the app and log in.";
    } else {
      msg.textContent = (body.error && body.error.message) || "The password could not be changed.";
    }
  } catch (err) {
    msg.textContent = "No connection. Try again.";
  }
});
</script>`
  );
}
