import { z } from "zod";
import { hashPassword } from "./crypto.js";
import { newPasswordSchema } from "./password.js";

/** What the seed needs from the database, so the rule can be tested without one. */
export interface AdminSeedDb {
  adminUser: {
    findUnique(args: { where: { email: string } }): Promise<unknown>;
    create(args: { data: { email: string; passwordHash: string; role: string } }): Promise<unknown>;
  };
}

export type AdminSeedResult =
  | { status: "skipped"; reason: string }
  | { status: "exists"; email: string }
  | { status: "created"; email: string };

const adminSeedSchema = z.object({
  ADMIN_EMAIL: z.string().trim().toLowerCase().email("ADMIN_EMAIL is not a valid email address"),
  ADMIN_PASSWORD: newPasswordSchema("ADMIN_PASSWORD"),
});

/**
 * Creates the one admin named by ADMIN_EMAIL and ADMIN_PASSWORD, if it does not exist yet. No
 * admin account or password is ever written in the code. With either variable missing it creates
 * nothing; a weak password or a bad email is refused. The password is never printed or returned.
 */
export async function seedAdmin(
  db: AdminSeedDb,
  vars: Record<string, string | undefined>
): Promise<AdminSeedResult> {
  if (!vars["ADMIN_EMAIL"] || !vars["ADMIN_PASSWORD"]) {
    return { status: "skipped", reason: "ADMIN_EMAIL and ADMIN_PASSWORD are not both set" };
  }

  const parsed = adminSeedSchema.safeParse(vars);
  if (!parsed.success) {
    throw new Error(`Admin not created: ${parsed.error.errors.map((e) => e.message).join("; ")}`);
  }

  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = parsed.data;
  if (await db.adminUser.findUnique({ where: { email } })) {
    return { status: "exists", email };
  }

  await db.adminUser.create({
    data: { email, passwordHash: await hashPassword(password), role: "ADMIN" },
  });
  return { status: "created", email };
}

/** Mock users carry published passwords, so they are refused in production. */
export function assertMockDataAllowed(vars: Record<string, string | undefined>): void {
  if (vars["SEED_MOCK_DATA"] === "true" && vars["NODE_ENV"] === "production") {
    throw new Error("SEED_MOCK_DATA=true is refused with NODE_ENV=production");
  }
}
