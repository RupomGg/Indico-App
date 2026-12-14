import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { FastifyInstance } from "fastify";
import { createEmailSender, escapeHtml, linkEmail, type EmailMessage } from "../../src/lib/email.js";
import { AuthService, RESEND_VERIFICATION_MESSAGE } from "../../src/modules/auth/auth.service.js";
import { prisma } from "../../src/lib/prisma.js";
import { hashToken } from "../../src/lib/crypto.js";
import { buildApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { HTML_PAGE_ROUTE, assertNo500AndNoLeaks } from "../../src/lib/routeCrawler.js";

/**
 * Email (mainnet-launch A4):
 * | Unit                         | Case                                   | Outcome                                  |
 * |------------------------------|----------------------------------------|------------------------------------------|
 * | resend driver                | provider 200                           | one POST, bearer key, from/to/subject    |
 * | resend driver                | provider 4xx/5xx, network error        | throws, no retry                         |
 * | log driver                   | any                                    | no request                               |
 * | linkEmail                    | link/intro with HTML characters        | escaped in HTML, plain in text           |
 * | register                     | new email                              | one email, link holds the raw token      |
 * | register                     | sending fails                          | account still created, no throw          |
 * | reset request                | known / unknown email                  | one email / none; same answer            |
 * | resend-verification          | unknown, verified, unverified          | none, none, one with a new token; same   |
 * |                              |                                        | answer every time                        |
 * | GET /auth/verify-email/:t    | valid / unknown or expired / > 256     | 200 page / 400 page / 400 JSON           |
 * | GET /auth/reset-password/:t  | any token                              | 200 form, token not in the page          |
 * | pages                        | headers                                | no-store, no-referrer, CSP, text/html    |
 */
const ok = async () => ({ ok: true, status: 200 });

describe("createEmailSender", () => {
  const message: EmailMessage = { to: "u@example.com", subject: "S", text: "T", html: "<p>H</p>" };

  it("resend: exactly one POST with the key, sender and message", async () => {
    const fetchImpl = vi.fn(ok);
    await createEmailSender({ EMAIL_DRIVER: "resend", RESEND_API_KEY: "re_key", EMAIL_FROM: "Indico <a@b.com>" }, fetchImpl)(
      message
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, any];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ Authorization: "Bearer re_key", "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual({
      from: "Indico <a@b.com>",
      to: ["u@example.com"],
      subject: "S",
      text: "T",
      html: "<p>H</p>",
    });
  });

  it.each([400, 401, 422, 429, 500, 503])("resend: provider status %i throws, once", async (status) => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status }));
    const send = createEmailSender({ EMAIL_DRIVER: "resend", RESEND_API_KEY: "k", EMAIL_FROM: "a@b.com" }, fetchImpl);
    await expect(send(message)).rejects.toThrow(`Email provider answered ${status}`);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("resend: a network error throws", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    const send = createEmailSender({ EMAIL_DRIVER: "resend", RESEND_API_KEY: "k", EMAIL_FROM: "a@b.com" }, fetchImpl);
    await expect(send(message)).rejects.toThrow("ECONNRESET");
  });

  it("log: sends nothing over the network", async () => {
    const fetchImpl = vi.fn(ok);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await createEmailSender({ EMAIL_DRIVER: "log" }, fetchImpl)(message);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});

describe("linkEmail and escapeHtml", () => {
  it("escapes every HTML character in the HTML part, keeps text plain", () => {
    const m = linkEmail("u@x.com", "S", `<b>"&'`, "https://x/a?b=1&c=<2>", "end");
    expect(m.html).not.toContain("<b>");
    expect(m.html).toContain("&lt;b&gt;&quot;&amp;&#39;");
    expect(m.html).toContain('href="https://x/a?b=1&amp;c=&lt;2&gt;"');
    expect(m.text).toBe(`<b>"&'\n\nhttps://x/a?b=1&c=<2>\n\nend`);
  });

  it("escapeHtml leaves plain text unchanged", () => {
    expect(escapeHtml("plain text 123")).toBe("plain text 123");
  });
});

describe("AuthService emails", () => {
  let sent: EmailMessage[];

  beforeEach(() => {
    vi.restoreAllMocks();
    sent = [];
    AuthService.sendEmail = async (m) => {
      sent.push(m);
    };
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it("register emails one verification link holding the token, under PUBLIC_API_URL", async () => {
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue(null);
    const create = vi.spyOn(prisma.user, "create").mockResolvedValue({ id: "u1", email: "new@example.com" } as any);
    const result = await AuthService.register("new@example.com", "Password123!");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe("new@example.com");
    const link = `${env.PUBLIC_API_URL}/auth/verify-email/${result.verificationToken}`;
    expect(sent[0]!.text).toContain(link);
    expect(create.mock.calls[0]![0].data.emailVerifyToken).toBe(hashToken(result.verificationToken!));
  });

  it("register still creates the account when sending fails, and does not throw", async () => {
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue(null);
    const create = vi.spyOn(prisma.user, "create").mockResolvedValue({ id: "u1", email: "new@example.com" } as any);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    AuthService.sendEmail = async () => {
      throw new Error("Email provider answered 500");
    };
    const result = await AuthService.register("new@example.com", "Password123!");
    expect(result.userId).toBe("u1");
    expect(create).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]![0])).toContain("Not sent");
    expect(String(error.mock.calls[0]![0])).not.toContain(result.verificationToken!);
  });

  it("reset request emails a reset link to a known email", async () => {
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue({ id: "u1", email: "known@example.com" } as any);
    const update = vi.spyOn(prisma.user, "update").mockResolvedValue({} as any);
    const result = await AuthService.requestPasswordReset("known@example.com");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain(`${env.PUBLIC_API_URL}/auth/reset-password/${result.resetToken}`);
    expect(update.mock.calls[0]![0].data.passwordResetToken).toBe(hashToken(result.resetToken!));
  });

  it("reset request sends nothing for an unknown email, with the same answer", async () => {
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue({ id: "u1", email: "known@example.com" } as any);
    vi.spyOn(prisma.user, "update").mockResolvedValue({} as any);
    const known = await AuthService.requestPasswordReset("known@example.com");
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue(null);
    const unknown = await AuthService.requestPasswordReset("nobody@example.com");
    expect(sent).toHaveLength(1);
    expect(unknown.message).toBe(known.message);
  });

  it.each([
    ["unknown", null, 0],
    ["already verified", { id: "u1", email: "v@example.com", isEmailVerified: true }, 0],
    ["unverified", { id: "u1", email: "v@example.com", isEmailVerified: false }, 1],
  ])("resend-verification, %s email: %i email, same answer", async (_name, user, emails) => {
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue(user as any);
    const update = vi.spyOn(prisma.user, "update").mockResolvedValue({} as any);
    const result = await AuthService.resendVerification("v@example.com");
    expect(result).toEqual({ message: RESEND_VERIFICATION_MESSAGE });
    expect(sent).toHaveLength(emails);
    expect(update).toHaveBeenCalledTimes(emails);
    if (emails) {
      const token = sent[0]!.text.match(/verify-email\/([0-9a-f]+)/)![1]!;
      const data = update.mock.calls[0]![0].data as any;
      expect(data.emailVerifyToken).toBe(hashToken(token));
      expect(data.emailVerifyExpiresAt.getTime()).toBeGreaterThan(Date.now() + 23 * 3600 * 1000);
    }
  });
});

describe("Email link pages (routes)", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    AuthService.sendEmail = async () => {};
  });

  const expectPageHeaders = (headers: Record<string, any>) => {
    expect(String(headers["content-type"])).toMatch(/^text\/html/);
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(String(headers["content-security-policy"])).toContain("frame-ancestors 'none'");
  };

  it.each(["/auth", "/api/v1/auth"])("%s/verify-email/:token with a valid token verifies and answers 200 HTML", async (prefix) => {
    vi.spyOn(prisma.user, "findFirst").mockResolvedValue({ id: "u1" } as any);
    const update = vi.spyOn(prisma.user, "update").mockResolvedValue({} as any);
    const res = await app.inject({ method: "GET", url: `${prefix}/verify-email/abc123` });
    expect(res.statusCode).toBe(200);
    expectPageHeaders(res.headers);
    expect(res.body).toContain("Your email is verified");
    expect(update.mock.calls[0]![0].data).toMatchObject({ isEmailVerified: true, emailVerifyToken: null });
  });

  it("verify-email with an unknown or expired token answers a 400 HTML page and changes nothing", async () => {
    vi.spyOn(prisma.user, "findFirst").mockResolvedValue(null);
    const update = vi.spyOn(prisma.user, "update");
    const res = await app.inject({ method: "GET", url: "/auth/verify-email/nope" });
    expect(res.statusCode).toBe(400);
    expectPageHeaders(res.headers);
    expect(res.body).toContain("invalid or has expired");
    expect(update).not.toHaveBeenCalled();
  });

  it("verify-email with a token over 256 characters is refused before the database", async () => {
    const find = vi.spyOn(prisma.user, "findFirst");
    const res = await app.inject({ method: "GET", url: `/auth/verify-email/${"a".repeat(257)}` });
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).success).toBe(false);
    expect(find).not.toHaveBeenCalled();
  });

  it("reset-password/:token serves the form and never writes the token into the page", async () => {
    const token = "deadbeef".repeat(8);
    const res = await app.inject({ method: "GET", url: `/auth/reset-password/${token}` });
    expect(res.statusCode).toBe(200);
    expectPageHeaders(res.headers);
    expect(res.body).toContain("Choose a new password");
    expect(res.body).toContain("At least 8 characters");
    expect(res.body).not.toContain(token);
  });

  it("an HTML token in the path is never reflected into a page", async () => {
    vi.spyOn(prisma.user, "findFirst").mockResolvedValue(null);
    const evil = encodeURIComponent("<script>alert(1)</script>");
    for (const path of ["verify-email", "reset-password"]) {
      const res = await app.inject({ method: "GET", url: `/auth/${path}/${evil}` });
      expect(res.body).not.toContain("alert(1)");
    }
  });

  it("POST /auth/resend-verification answers the same for any email", async () => {
    vi.spyOn(prisma.user, "findUnique").mockResolvedValue(null);
    const res = await app.inject({ method: "POST", url: "/auth/resend-verification", payload: { email: "x@example.com" } });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ success: true, data: { message: RESEND_VERIFICATION_MESSAGE } });
  });

  it.each([{}, { email: "not-an-email" }, { email: "" }, { email: 5 }])(
    "POST /auth/resend-verification refuses %j with 400",
    async (payload) => {
      const res = await app.inject({ method: "POST", url: "/auth/resend-verification", payload });
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).success).toBe(false);
    }
  );

  it("the sweep still rejects HTML from any other route, and from a page route without text/html", () => {
    const html = { statusCode: 200, body: "<p>x</p>", headers: { "content-type": "text/html; charset=utf-8" } };
    expect(() => assertNo500AndNoLeaks(html, { method: "GET", url: "/auth/verify-email/x" })).not.toThrow();
    expect(() => assertNo500AndNoLeaks(html, { method: "GET", url: "/auth/login" })).toThrow("FORMAT VIOLATION");
    expect(() =>
      assertNo500AndNoLeaks({ ...html, headers: { "content-type": "text/plain" } }, { method: "GET", url: "/auth/verify-email/x" })
    ).toThrow("FORMAT VIOLATION");
  });

  it("the sweep allows HTML only on the two page routes", () => {
    for (const url of ["/auth/verify-email/x", "/api/v1/auth/reset-password/x"]) expect(HTML_PAGE_ROUTE.test(url)).toBe(true);
    for (const url of ["/auth/verify-email", "/auth/login", "/auth/verify-email/x/y", "/profile/verify-email/x"]) {
      expect(HTML_PAGE_ROUTE.test(url)).toBe(false);
    }
  });
});
