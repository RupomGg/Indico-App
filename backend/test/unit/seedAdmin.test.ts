import { describe, it, expect, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { seedAdmin, assertMockDataAllowed, type AdminSeedDb } from "../../src/lib/seedAdmin.js";
import { verifyPassword } from "../../src/lib/crypto.js";

/**
 * Admin seed (mainnet-launch A1):
 * | ADMIN_EMAIL        | ADMIN_PASSWORD     | Admin exists | Outcome                           |
 * |--------------------|--------------------|--------------|-----------------------------------|
 * | absent             | absent             | -            | skipped, nothing written          |
 * | set                | absent / ""        | -            | skipped                           |
 * | absent / ""        | set                | -            | skipped                           |
 * | not an email       | valid              | -            | refused, nothing written          |
 * | valid              | weak (each rule)   | -            | refused, nothing written          |
 * | " Admin@X.com "    | valid              | no           | created as "admin@x.com"          |
 * | valid              | valid              | yes          | exists, nothing written           |
 * The password never appears in the result or the error.
 */
const GOOD = "Str0ng!Passw0rd";

function fakeDb(existing: Set<string> = new Set()) {
  const created: { email: string; passwordHash: string; role: string }[] = [];
  const db: AdminSeedDb = {
    adminUser: {
      findUnique: vi.fn(async ({ where }) => (existing.has(where.email) ? { email: where.email } : null)),
      create: vi.fn(async ({ data }) => {
        created.push(data);
        existing.add(data.email);
        return data;
      }),
    },
  };
  return { db, created };
}

describe("seedAdmin (A1)", () => {
  it.each([
    [{}],
    [{ ADMIN_EMAIL: "a@b.com" }],
    [{ ADMIN_EMAIL: "a@b.com", ADMIN_PASSWORD: "" }],
    [{ ADMIN_PASSWORD: GOOD }],
    [{ ADMIN_EMAIL: "", ADMIN_PASSWORD: GOOD }],
  ])("skips and writes nothing when a variable is missing: %j", async (vars) => {
    const { db, created } = fakeDb();
    const result = await seedAdmin(db, vars);
    expect(result.status).toBe("skipped");
    expect(created).toHaveLength(0);
    expect(db.adminUser.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ["short1!A", "not-an-email"],
    ["Sh0rt!", "a@b.com"],
    ["nouppercase1!", "a@b.com"],
    ["NoNumber!!", "a@b.com"],
    ["NoSymbol123", "a@b.com"],
  ])("refuses password %s / email %s and writes nothing", async (password, email) => {
    const { db, created } = fakeDb();
    const error = await seedAdmin(db, { ADMIN_EMAIL: email, ADMIN_PASSWORD: password }).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/^Admin not created/);
    expect(error.message).not.toContain(password);
    expect(created).toHaveLength(0);
  });

  it("creates exactly one admin, email normalised, password hashed and never returned", async () => {
    const { db, created } = fakeDb();
    const result = await seedAdmin(db, { ADMIN_EMAIL: " Admin@Example.COM ", ADMIN_PASSWORD: GOOD });
    expect(result).toEqual({ status: "created", email: "admin@example.com" });
    expect(JSON.stringify(result)).not.toContain(GOOD);
    expect(created).toHaveLength(1);
    expect(created[0]!.role).toBe("ADMIN");
    expect(created[0]!.passwordHash).not.toBe(GOOD);
    expect(await verifyPassword(GOOD, created[0]!.passwordHash)).toBe(true);
  });

  it("running it twice creates nothing the second time", async () => {
    const { db, created } = fakeDb();
    const vars = { ADMIN_EMAIL: "admin@example.com", ADMIN_PASSWORD: GOOD };
    await seedAdmin(db, vars);
    expect(await seedAdmin(db, vars)).toEqual({ status: "exists", email: "admin@example.com" });
    expect(created).toHaveLength(1);
  });
});

describe("assertMockDataAllowed (A1)", () => {
  it("refuses mock data in production", () => {
    expect(() => assertMockDataAllowed({ SEED_MOCK_DATA: "true", NODE_ENV: "production" })).toThrow(
      "SEED_MOCK_DATA"
    );
  });

  it.each([
    [{ SEED_MOCK_DATA: "true", NODE_ENV: "development" }],
    [{ SEED_MOCK_DATA: "true" }],
    [{ SEED_MOCK_DATA: "false", NODE_ENV: "production" }],
    [{ NODE_ENV: "production" }],
  ])("allows %j", (vars) => {
    expect(() => assertMockDataAllowed(vars)).not.toThrow();
  });
});

describe("no admin password in the repository (A1)", () => {
  it("the old default admin password appears in no tracked file", () => {
    // Built from parts so this test file does not contain it either.
    const old = ["Indico", "Admin", "2026", "!"].join("");
    let found = "";
    try {
      found = execFileSync("git", ["grep", "-l", "-F", old], { encoding: "utf8" });
    } catch {
      found = ""; // git grep exits 1 when nothing matches
    }
    expect(found.trim()).toBe("");
  });
});
