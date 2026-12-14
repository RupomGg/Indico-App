import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { AuthService } from "./auth.service.js";
import {
  RegisterRequestSchema,
  RegisterResponseSchema,
  VerifyEmailRequestSchema,
  LoginRequestSchema,
  LoginResponseSchema,
  ResetPasswordRequestSchema,
  ResetPasswordConfirmSchema,
} from "./auth.schemas.js";
import { authenticate } from "../../middleware/auth.js";
import { BadRequestError } from "../../lib/errors.js";
import { PAGE_HEADERS, verifiedPage, verifyFailedPage, resetFormPage } from "./auth.pages.js";

const TokenParamsSchema = z.object({ token: z.string().min(1).max(256) });

const MessageResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    message: z.string(),
  }),
});

export async function authRoutes(app: FastifyInstance) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  // POST /register
  typedApp.post(
    "/register",
    {
      schema: {
        tags: ["Auth"],
        summary: "Register new account (U-01)",
        body: RegisterRequestSchema,
        response: {
          201: RegisterResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await AuthService.register(
        request.body.email,
        request.body.password
      );
      return reply.status(201).send({
        success: true as const,
        data: result,
      });
    }
  );

  // POST /verify-email
  typedApp.post(
    "/verify-email",
    {
      schema: {
        tags: ["Auth"],
        summary: "Verify user email address (U-01)",
        body: VerifyEmailRequestSchema,
        response: {
          200: MessageResponseSchema,
        },
      },
    },
    async (request) => {
      const result = await AuthService.verifyEmail(request.body.token);
      return { success: true as const, data: result };
    }
  );

  // GET /verify-email/:token: the link in the verification email (A4)
  typedApp.get(
    "/verify-email/:token",
    {
      schema: {
        tags: ["Auth"],
        summary: "Verification link opened from the email; answers an HTML page (U-01)",
        params: TokenParamsSchema,
      },
    },
    async (request, reply) => {
      reply.headers(PAGE_HEADERS);
      try {
        await AuthService.verifyEmail(request.params.token);
      } catch (err) {
        if (err instanceof BadRequestError) return reply.status(400).send(verifyFailedPage());
        throw err;
      }
      return reply.status(200).send(verifiedPage());
    }
  );

  // POST /resend-verification (A4)
  typedApp.post(
    "/resend-verification",
    {
      schema: {
        tags: ["Auth"],
        summary: "Send a new verification link; same answer for any email (U-01)",
        body: ResetPasswordRequestSchema,
        response: {
          200: MessageResponseSchema,
        },
      },
    },
    async (request) => {
      const result = await AuthService.resendVerification(request.body.email);
      return { success: true as const, data: result };
    }
  );

  // POST /login
  typedApp.post(
    "/login",
    {
      schema: {
        tags: ["Auth"],
        summary: "Login and obtain session token (U-03)",
        body: LoginRequestSchema,
        response: {
          200: LoginResponseSchema,
        },
      },
    },
    async (request) => {
      const result = await AuthService.login(
        request.body.email,
        request.body.password
      );
      return { success: true as const, data: result };
    }
  );

  // POST /logout
  typedApp.post(
    "/logout",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Auth"],
        summary: "Logout and revoke active session (U-03)",
        security: [{ bearerAuth: [] }],
        response: {
          200: MessageResponseSchema,
        },
      },
    },
    async (request) => {
      const result = await AuthService.logout(request.session!.tokenHash);
      return { success: true as const, data: result };
    }
  );

  // POST /refresh
  typedApp.post(
    "/refresh",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Auth"],
        summary: "Refresh active session token",
        security: [{ bearerAuth: [] }],
        response: {
          200: z.object({
            success: z.literal(true),
            data: z.object({
              token: z.string(),
              expiresAt: z.string(),
            }),
          }),
        },
      },
    },
    async (request) => {
      const result = await AuthService.refresh(request.session!.tokenHash);
      return { success: true as const, data: result };
    }
  );

  // POST /reset-password/request
  typedApp.post(
    "/reset-password/request",
    {
      schema: {
        tags: ["Auth"],
        summary: "Request a password reset link (U-03)",
        body: ResetPasswordRequestSchema,
        response: {
          200: z.object({
            success: z.literal(true),
            data: z.object({
              message: z.string(),
              resetToken: z.string().optional(),
            }),
          }),
        },
      },
    },
    async (request) => {
      const result = await AuthService.requestPasswordReset(request.body.email);
      return { success: true as const, data: result };
    }
  );

  // GET /reset-password/:token: the link in the reset email, a form that posts to /confirm (A4)
  typedApp.get(
    "/reset-password/:token",
    {
      schema: {
        tags: ["Auth"],
        summary: "Password reset link opened from the email; answers an HTML form (U-03)",
        params: TokenParamsSchema,
      },
    },
    async (_request, reply) => {
      return reply.status(200).headers(PAGE_HEADERS).send(resetFormPage());
    }
  );

  // POST /reset-password/confirm
  typedApp.post(
    "/reset-password/confirm",
    {
      schema: {
        tags: ["Auth"],
        summary: "Confirm password reset with new password (U-03)",
        body: ResetPasswordConfirmSchema,
        response: {
          200: MessageResponseSchema,
        },
      },
    },
    async (request) => {
      const result = await AuthService.confirmPasswordReset(
        request.body.token,
        request.body.newPassword
      );
      return { success: true as const, data: result };
    }
  );
}
