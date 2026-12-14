import { describe, it, expect } from "vitest";
import { parseEnv } from "../../src/config/env.js";

/**
 * Indexer and keeper timing settings:
 * | Variable          | Absent  | Valid examples     | Refused                          |
 * |-------------------|---------|--------------------|----------------------------------|
 * | POLL_INTERVAL_MS  | 15000   | 1000, 3000, 60000  | 0, 999, -1, "abc", 1.5           |
 * | SWEEP_INTERVAL_MS | 60000   | 5000, 300000       | 0, 4999, "abc"                   |
 * | LOG_BLOCK_RANGE   | 200     | 1, 10, 2000, 10000 | 0, 10001, -5, "x"                |
 *
 * Base makes a block every 0.2 s (measured on Sepolia and mainnet, 2026-11-16), so one log query must
 * cover at least a whole poll interval, or the indexer falls further behind every round.
 */
const base = { DATABASE_URL: "postgres://x", JWT_SECRET: "a".repeat(32) };

describe("Indexer timing settings", () => {
  it("defaults to values that fit Base's public RPC", () => {
    const env = parseEnv(base);
    expect(env.POLL_INTERVAL_MS).toBe(15000);
    expect(env.SWEEP_INTERVAL_MS).toBe(60000);
    expect(env.LOG_BLOCK_RANGE).toBe(200);
  });

  it("by default one log query covers more than a whole poll interval of 0.2 s blocks", () => {
    const env = parseEnv(base);
    expect(env.LOG_BLOCK_RANGE * 200).toBeGreaterThan(env.POLL_INTERVAL_MS);
  });

  it.each([
    ["POLL_INTERVAL_MS", "1000", 1000],
    ["POLL_INTERVAL_MS", "60000", 60000],
    ["SWEEP_INTERVAL_MS", "5000", 5000],
    ["LOG_BLOCK_RANGE", "1", 1],
    ["LOG_BLOCK_RANGE", "10000", 10000],
  ])("%s=%s is accepted", (key, value, expected) => {
    expect((parseEnv({ ...base, [key]: value }) as any)[key]).toBe(expected);
  });

  it.each([
    ["POLL_INTERVAL_MS", "0"],
    ["POLL_INTERVAL_MS", "999"],
    ["POLL_INTERVAL_MS", "-1"],
    ["POLL_INTERVAL_MS", "abc"],
    ["POLL_INTERVAL_MS", "1.5"],
    ["SWEEP_INTERVAL_MS", "4999"],
    ["SWEEP_INTERVAL_MS", "abc"],
    ["LOG_BLOCK_RANGE", "0"],
    ["LOG_BLOCK_RANGE", "10001"],
    ["LOG_BLOCK_RANGE", "-5"],
    ["LOG_BLOCK_RANGE", "x"],
  ])("%s=%s is refused at startup", (key, value) => {
    expect(() => parseEnv({ ...base, [key]: value })).toThrow(key);
  });
});

/**
 * Network settings and the encryption key (mainnet-launch A2, A3):
 * | Setting                 | development / test                     | production                          |
 * |-------------------------|----------------------------------------|-------------------------------------|
 * | RPC_URL                 | absent: public RPC of the chain        | absent: refused                     |
 * | CHAIN_ID                | absent: 84532; 8453, 84532 ok; else no | absent: refused; else as dev        |
 * | INDICO_LEDGER_ADDRESS   | absent: current Sepolia ledger (84532) | absent: refused                     |
 * |                         | absent on 8453: refused                |                                     |
 * | USDC_ADDRESS            | absent: Circle's for the chain;        | absent: refused; else as dev        |
 * |                         | other chain's or random: refused       |                                     |
 * | DOCUMENT_ENCRYPTION_KEY | absent: example key; >= 32 chars       | absent, example (any case), 63, 65, |
 * |                         |                                        | non-hex: refused; 64 hex: accepted  |
 */
const MAINNET_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const LEDGER = "0x1111111111111111111111111111111111111111";
const GOOD_KEY = "ab".repeat(32);
const EXAMPLE_KEY = "0123456789abcdef".repeat(4);
const prod = {
  ...base,
  NODE_ENV: "production",
  RPC_URL: "https://base-mainnet.example.com/v2/secret",
  CHAIN_ID: "8453",
  INDICO_LEDGER_ADDRESS: LEDGER,
  USDC_ADDRESS: MAINNET_USDC,
  DOCUMENT_ENCRYPTION_KEY: GOOD_KEY,
  EMAIL_DRIVER: "resend",
  RESEND_API_KEY: "re_test",
  EMAIL_FROM: "Indico <no-reply@example.com>",
  PUBLIC_API_URL: "https://api.example.com",
  STORAGE_DRIVER: "s3",
  S3_BUCKET: "indico-documents",
  S3_REGION: "us-east-2",
  S3_ACCESS_KEY_ID: "AKIDEXAMPLE",
  S3_SECRET_ACCESS_KEY: "secret",
};

describe("Network settings (A2)", () => {
  it("outside production defaults to Base Sepolia, the current ledger and Circle's Sepolia USDC", () => {
    const env = parseEnv(base);
    expect(env.CHAIN_ID).toBe(84532);
    expect(env.RPC_URL).toBe("https://sepolia.base.org");
    expect(env.INDICO_LEDGER_ADDRESS).toBe("0xBB1925cf6E5D6C66255B1B13a0430E7643b990D3");
    expect(env.USDC_ADDRESS).toBe(SEPOLIA_USDC);
  });

  it("the retired ledger is no longer a default", () => {
    expect(parseEnv(base).INDICO_LEDGER_ADDRESS).not.toBe("0x422D36E2198863C5b2A6B8E2865fBf5196de96cF");
  });

  it("a complete mainnet production configuration is accepted as given", () => {
    const env = parseEnv(prod);
    expect(env.CHAIN_ID).toBe(8453);
    expect(env.RPC_URL).toBe(prod.RPC_URL);
    expect(env.INDICO_LEDGER_ADDRESS).toBe(LEDGER);
    expect(env.USDC_ADDRESS).toBe(MAINNET_USDC);
    expect(env.DOCUMENT_ENCRYPTION_KEY).toBe(GOOD_KEY);
  });

  it("a complete Sepolia production configuration is accepted", () => {
    expect(parseEnv({ ...prod, CHAIN_ID: "84532", USDC_ADDRESS: SEPOLIA_USDC }).CHAIN_ID).toBe(84532);
  });

  it.each(["RPC_URL", "CHAIN_ID", "INDICO_LEDGER_ADDRESS", "USDC_ADDRESS", "DOCUMENT_ENCRYPTION_KEY"])(
    "production without %s is refused",
    (key) => {
      const vars: Record<string, string | undefined> = { ...prod };
      delete vars[key];
      expect(() => parseEnv(vars)).toThrow(`${key} is required with NODE_ENV=production`);
    }
  );

  it.each(["1", "8452", "11155111", "31337", "abc"])("CHAIN_ID=%s is refused", (chain) => {
    expect(() => parseEnv({ ...base, CHAIN_ID: chain })).toThrow("CHAIN_ID");
  });

  it.each([
    ["8453", SEPOLIA_USDC],
    ["84532", MAINNET_USDC],
    ["8453", LEDGER],
  ])("chain %s with USDC %s is refused", (chain, usdc) => {
    expect(() => parseEnv({ ...base, CHAIN_ID: chain, USDC_ADDRESS: usdc, INDICO_LEDGER_ADDRESS: LEDGER })).toThrow(
      "USDC_ADDRESS must be Circle's USDC"
    );
  });

  it("Circle's USDC is matched in any letter case", () => {
    expect(parseEnv({ ...prod, USDC_ADDRESS: MAINNET_USDC.toLowerCase() }).USDC_ADDRESS).toBe(MAINNET_USDC.toLowerCase());
  });

  it("chain 8453 outside production still needs a ledger address and defaults to mainnet USDC and RPC", () => {
    expect(() => parseEnv({ ...base, CHAIN_ID: "8453" })).toThrow("no mainnet default");
    const env = parseEnv({ ...base, CHAIN_ID: "8453", INDICO_LEDGER_ADDRESS: LEDGER });
    expect(env.USDC_ADDRESS).toBe(MAINNET_USDC);
    expect(env.RPC_URL).toBe("https://mainnet.base.org");
  });
});

describe("Document encryption key (A3)", () => {
  it.each([
    ["the example key", EXAMPLE_KEY, "public example key"],
    ["the example key in capitals", EXAMPLE_KEY.toUpperCase(), "public example key"],
    ["63 hex characters", GOOD_KEY.slice(1), "exactly 64 hex"],
    ["65 hex characters", GOOD_KEY + "a", "exactly 64 hex"],
    ["64 characters, not hex", "zz".repeat(32), "exactly 64 hex"],
  ])("production refuses %s", (_name, key, message) => {
    expect(() => parseEnv({ ...prod, DOCUMENT_ENCRYPTION_KEY: key })).toThrow(message);
  });

  it("production accepts 64 hex characters in either case", () => {
    expect(parseEnv({ ...prod, DOCUMENT_ENCRYPTION_KEY: GOOD_KEY.toUpperCase() }).DOCUMENT_ENCRYPTION_KEY).toBe(
      GOOD_KEY.toUpperCase()
    );
  });

  it("development is unchanged: example key by default, any key of 32 or more characters", () => {
    expect(parseEnv(base).DOCUMENT_ENCRYPTION_KEY).toBe(EXAMPLE_KEY);
    expect(parseEnv({ ...base, DOCUMENT_ENCRYPTION_KEY: "x".repeat(32) }).DOCUMENT_ENCRYPTION_KEY).toBe("x".repeat(32));
    expect(() => parseEnv({ ...base, DOCUMENT_ENCRYPTION_KEY: "x".repeat(31) })).toThrow("DOCUMENT_ENCRYPTION_KEY");
  });

  it("a refusal never prints the key", () => {
    const secret = "cd".repeat(31) + "z1";
    const error = (() => {
      try {
        parseEnv({ ...prod, DOCUMENT_ENCRYPTION_KEY: secret });
      } catch (e) {
        return e as Error;
      }
    })();
    expect(error?.message).not.toContain(secret);
  });
});

/**
 * Email settings (A4):
 * | Setting        | development / test                  | production                        |
 * |----------------|-------------------------------------|-----------------------------------|
 * | EMAIL_DRIVER   | absent: log; log or resend          | must be resend                    |
 * | RESEND_API_KEY | required when the driver is resend  | required                          |
 * | EMAIL_FROM     | required when the driver is resend  | required                          |
 * | PUBLIC_API_URL | absent: http://localhost:PORT       | required, https only              |
 * A trailing slash is dropped, so links never hold "//".
 */
describe("Email settings (A4)", () => {
  it("development defaults to the log driver and a localhost link base", () => {
    const env = parseEnv({ ...base, PORT: "4000" });
    expect(env.EMAIL_DRIVER).toBe("log");
    expect(env.PUBLIC_API_URL).toBe("http://localhost:4000");
  });

  it("drops a trailing slash from PUBLIC_API_URL", () => {
    expect(parseEnv({ ...prod, PUBLIC_API_URL: "https://api.example.com//" }).PUBLIC_API_URL).toBe(
      "https://api.example.com"
    );
  });

  it.each([
    ["EMAIL_DRIVER", "log", "EMAIL_DRIVER must be resend"],
    ["EMAIL_DRIVER", undefined, "EMAIL_DRIVER must be resend"],
    ["PUBLIC_API_URL", undefined, "PUBLIC_API_URL is required"],
    ["PUBLIC_API_URL", "http://api.example.com", "must start with https://"],
    ["RESEND_API_KEY", undefined, "RESEND_API_KEY is required"],
    ["EMAIL_FROM", undefined, "EMAIL_FROM is required"],
  ])("production with %s=%s is refused", (key, value, message) => {
    const vars: Record<string, string | undefined> = { ...prod, [key]: value };
    if (value === undefined) delete vars[key];
    expect(() => parseEnv(vars)).toThrow(message);
  });

  it.each(["RESEND_API_KEY", "EMAIL_FROM"])("the resend driver needs %s in development too", (key) => {
    const vars: Record<string, string | undefined> = {
      ...base,
      EMAIL_DRIVER: "resend",
      RESEND_API_KEY: "re_test",
      EMAIL_FROM: "a@b.com",
    };
    delete vars[key];
    expect(() => parseEnv(vars)).toThrow(`${key} is required with EMAIL_DRIVER=resend`);
  });

  it.each(["smtp", "", "LOG"])("EMAIL_DRIVER=%s is refused", (driver) => {
    expect(() => parseEnv({ ...base, EMAIL_DRIVER: driver })).toThrow("EMAIL_DRIVER");
  });
});

/**
 * Document store settings (A5):
 * | Setting              | development / test                   | production                 |
 * |----------------------|--------------------------------------|----------------------------|
 * | STORAGE_DRIVER       | absent: local; local or s3           | must be s3                 |
 * | S3_BUCKET            | required with s3; S3 naming rules    | required                   |
 * | S3_REGION            | required with s3; lowercase, dashes  | required                   |
 * | S3_ACCESS_KEY_ID     | required with s3                     | required                   |
 * | S3_SECRET_ACCESS_KEY | required with s3                     | required                   |
 * | S3_ENDPOINT          | optional URL (S3-compatible store)   | optional                   |
 */
describe("Document store settings (A5)", () => {
  it("development defaults to the local disk", () => {
    expect(parseEnv(base).STORAGE_DRIVER).toBe("local");
  });

  it("production accepts s3 with its four settings", () => {
    const env = parseEnv(prod);
    expect(env.STORAGE_DRIVER).toBe("s3");
    expect(env.S3_BUCKET).toBe("indico-documents");
    expect(env.S3_ENDPOINT).toBeUndefined();
  });

  it.each([
    ["STORAGE_DRIVER", "local", "STORAGE_DRIVER must be s3"],
    ["STORAGE_DRIVER", undefined, "STORAGE_DRIVER must be s3"],
    ["S3_BUCKET", undefined, "S3_BUCKET is required"],
    ["S3_REGION", undefined, "S3_REGION is required"],
    ["S3_ACCESS_KEY_ID", undefined, "S3_ACCESS_KEY_ID is required"],
    ["S3_SECRET_ACCESS_KEY", undefined, "S3_SECRET_ACCESS_KEY is required"],
  ])("production with %s=%s is refused", (key, value, message) => {
    const vars: Record<string, string | undefined> = { ...prod, [key]: value };
    if (value === undefined) delete vars[key];
    expect(() => parseEnv(vars)).toThrow(message);
  });

  it.each(["S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"])(
    "the s3 driver needs %s in development too",
    (key) => {
      const vars: Record<string, string | undefined> = {
        ...base,
        STORAGE_DRIVER: "s3",
        S3_BUCKET: "b-1",
        S3_REGION: "us-east-2",
        S3_ACCESS_KEY_ID: "id",
        S3_SECRET_ACCESS_KEY: "secret",
      };
      delete vars[key];
      expect(() => parseEnv(vars)).toThrow(`${key} is required with STORAGE_DRIVER=s3`);
    }
  );

  it.each(["Indico", "a", "-bucket", "bucket-", "bu_cket", "b".repeat(64)])("bucket name %s is refused", (name) => {
    expect(() => parseEnv({ ...prod, S3_BUCKET: name })).toThrow("Invalid S3 bucket name");
  });

  it.each(["abc", "my.bucket-1", "b".repeat(63)])("bucket name %s is accepted", (name) => {
    expect(parseEnv({ ...prod, S3_BUCKET: name }).S3_BUCKET).toBe(name);
  });

  it.each(["US-EAST-2", "us east 2", ""])("region %s is refused", (region) => {
    expect(() => parseEnv({ ...prod, S3_REGION: region })).toThrow("S3_REGION");
  });

  it.each(["", "not a url"])("endpoint %s is refused", (endpoint) => {
    expect(() => parseEnv({ ...prod, S3_ENDPOINT: endpoint })).toThrow("S3_ENDPOINT");
  });

  it.each(["ftp", "S3", ""])("STORAGE_DRIVER=%s is refused", (driver) => {
    expect(() => parseEnv({ ...base, STORAGE_DRIVER: driver })).toThrow("STORAGE_DRIVER");
  });
});
