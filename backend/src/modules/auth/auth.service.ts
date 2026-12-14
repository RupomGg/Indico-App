import { prisma } from "../../lib/prisma.js";
import {
  hashPassword,
  verifyPassword,
  generateSecureToken,
  hashToken,
} from "../../lib/crypto.js";
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} from "../../lib/errors.js";
import { env } from "../../config/env.js";
import { sendEmail, linkEmail, type EmailMessage } from "../../lib/email.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

/** The same answer whether or not the email is registered, so it never reveals an account. */
export const RESEND_VERIFICATION_MESSAGE =
  "If that email is registered and not yet verified, a new verification link has been sent.";

export class AuthService {
  /** Replaced in tests; production sends through `lib/email.ts`. */
  static sendEmail: (message: EmailMessage) => Promise<void> = sendEmail;

  /**
   * Sends one email. A failure is logged, never thrown: the account change already happened, and
   * the user can ask again (resend verification, or request a new reset). The link is not logged.
   */
  private static async deliver(message: EmailMessage): Promise<boolean> {
    try {
      await AuthService.sendEmail(message);
      return true;
    } catch (err: any) {
      console.error(`❌ [email] Not sent (${message.subject}): ${err?.message || err}`);
      return false;
    }
  }

  private static verificationEmail(email: string, rawToken: string): EmailMessage {
    return linkEmail(
      email,
      "Verify your email",
      "Welcome. Open this link to verify your email address:",
      `${env.PUBLIC_API_URL}/auth/verify-email/${rawToken}`,
      "The link is valid for 24 hours. If you did not create an account, ignore this email."
    );
  }

  /**
   * Registers a new user account (PRD §4.1 U-01).
   */
  static async register(email: string, password: string) {
    const existing = await prisma.user.findUnique({
      where: { email },
    });

    if (existing) {
      throw new ConflictError("An account with this email address already exists");
    }

    const passwordHash = await hashPassword(password);
    const rawVerificationToken = generateSecureToken();
    const verificationTokenHash = hashToken(rawVerificationToken);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        isEmailVerified: false,
        emailVerifyToken: verificationTokenHash,
        emailVerifyExpiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
        isApproved: false,
      },
    });

    await AuthService.deliver(AuthService.verificationEmail(user.email, rawVerificationToken));

    return {
      userId: user.id,
      email: user.email,
      message: "Registration successful. Check your email for the verification link.",
      verificationToken:
        process.env["NODE_ENV"] !== "production" ? rawVerificationToken : undefined,
    };
  }

  /**
   * Sends a fresh verification link to a registered, unverified email (A4). The previous link stops
   * working. The answer is the same in every case, so it never reveals whether an email is registered.
   */
  static async resendVerification(email: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && !user.isEmailVerified) {
      const rawToken = generateSecureToken();
      await prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerifyToken: hashToken(rawToken),
          emailVerifyExpiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
        },
      });
      await AuthService.deliver(AuthService.verificationEmail(user.email, rawToken));
    }
    return { message: RESEND_VERIFICATION_MESSAGE };
  }

  /**
   * Verifies an email using the token received (PRD §4.1 U-01).
   */
  static async verifyEmail(rawToken: string) {
    const tokenHash = hashToken(rawToken);

    const user = await prisma.user.findFirst({
      where: {
        emailVerifyToken: tokenHash,
        emailVerifyExpiresAt: {
          gt: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestError("Invalid or expired verification token");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        emailVerifyToken: null,
        emailVerifyExpiresAt: null,
      },
    });

    return { message: "Email successfully verified. You may now log in." };
  }

  /**
   * Authenticates user credentials and establishes a session (PRD §4.1 U-03).
   */
  static async login(email: string, password: string) {
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedError("Invalid email or password");
    }

    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedError("Invalid email or password");
    }

    // Generate session token
    const rawSessionToken = generateSecureToken(32);
    const tokenHash = hashToken(rawSessionToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    return {
      token: rawSessionToken,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: user.id,
        email: user.email,
        isEmailVerified: user.isEmailVerified,
        isApproved: user.isApproved,
      },
    };
  }

  /**
   * Revokes the active session token (PRD §4.1 U-03).
   */
  static async logout(tokenHash: string) {
    await prisma.session.updateMany({
      where: { tokenHash },
      data: { revokedAt: new Date() },
    });

    return { message: "Successfully logged out" };
  }

  /**
   * Rotates a session token before expiration.
   */
  static async refresh(currentTokenHash: string) {
    const session = await prisma.session.findUnique({
      where: { tokenHash: currentTokenHash },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedError("Invalid session");
    }

    // Revoke old session
    await prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    // Create new session
    const newRawToken = generateSecureToken(32);
    const newTokenHash = hashToken(newRawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    await prisma.session.create({
      data: {
        userId: session.userId,
        tokenHash: newTokenHash,
        expiresAt,
      },
    });

    return {
      token: newRawToken,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Requests a password reset token (PRD §4.1 U-03).
   */
  static async requestPasswordReset(email: string) {
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Do not disclose whether email exists (security practice)
      return { message: "If that email exists, a password reset token has been issued." };
    }

    const rawResetToken = generateSecureToken();
    const resetTokenHash = hashToken(rawResetToken);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: resetTokenHash,
        passwordResetExpiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      },
    });

    await AuthService.deliver(
      linkEmail(
        user.email,
        "Reset your password",
        "Open this link to choose a new password:",
        `${env.PUBLIC_API_URL}/auth/reset-password/${rawResetToken}`,
        "The link is valid for 1 hour. If you did not ask for this, ignore this email; your password has not changed."
      )
    );

    return {
      message: "If that email exists, a password reset token has been issued.",
      resetToken: process.env["NODE_ENV"] !== "production" ? rawResetToken : undefined,
    };
  }

  /**
   * Confirms password reset and revokes all active sessions (PRD §4.1 U-03).
   */
  static async confirmPasswordReset(rawToken: string, newPassword: string) {
    const tokenHash = hashToken(rawToken);

    const user = await prisma.user.findFirst({
      where: {
        passwordResetToken: tokenHash,
        passwordResetExpiresAt: {
          gt: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestError("Invalid or expired password reset token");
    }

    const newPasswordHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newPasswordHash,
          passwordResetToken: null,
          passwordResetExpiresAt: null,
        },
      }),
      // Revoke all existing sessions for this user
      prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: "Password reset successful. Please log in with your new password." };
  }
}
