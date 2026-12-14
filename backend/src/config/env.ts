import { z } from "zod";
import dotenv from "dotenv";
import { BASE_MAINNET, BASE_SEPOLIA, CIRCLE_USDC, SUPPORTED_CHAINS } from "../lib/network.js";

dotenv.config();

/** The example key printed in this repository: never accepted in production (mainnet-launch A3). */
export const EXAMPLE_ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

/** The current Base Sepolia ledger (C-086), the default outside production only. */
const TESTNET_LEDGER = "0xBB1925cf6E5D6C66255B1B13a0430E7643b990D3";

const DEFAULT_RPC: Record<number, string> = {
  [BASE_MAINNET]: "https://mainnet.base.org",
  [BASE_SEPOLIA]: "https://sepolia.base.org",
};

/** Required with NODE_ENV=production: no testnet default may ever reach mainnet (A2, A3). */
const PRODUCTION_REQUIRED = [
  "RPC_URL",
  "CHAIN_ID",
  "INDICO_LEDGER_ADDRESS",
  "USDC_ADDRESS",
  "DOCUMENT_ENCRYPTION_KEY",
] as const;

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default("0.0.0.0"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters long"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  RPC_URL: z.string().url().optional(),
  CHAIN_ID: z.coerce
    .number()
    .refine((c) => (SUPPORTED_CHAINS as readonly number[]).includes(c), "CHAIN_ID must be 8453 or 84532")
    .optional(),
  INDICO_LEDGER_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/, "Invalid IndicoLedger contract address")
    .optional(),
  USDC_ADDRESS: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/, "Invalid USDC contract address")
    .optional(),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_PATH: z.string().default("./storage"),
  // Document store (mainnet-launch A5). Required with STORAGE_DRIVER=s3; production requires s3,
  // because a host's local disk is wiped on every deploy. The key needs only s3:PutObject and
  // s3:GetObject on this bucket. S3_ENDPOINT only for an S3-compatible store other than AWS.
  S3_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, "Invalid S3 bucket name").optional(),
  S3_REGION: z.string().regex(/^[a-z0-9-]+$/, "Invalid S3 region").optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  S3_ENDPOINT: z.string().url().optional(),
  DOCUMENT_ENCRYPTION_KEY: z.string().min(32).optional(),
  // Gas only. Must hold no role on the ledger: it calls only the permissionless `sweep` (D-70)
  // and `liquidate` (D-07). Never grant it ADMIN_ROLE.
  KEEPER_PRIVATE_KEY: z
    .string()
    .regex(/^0x[a-fA-F0-9]{64}$/, "Invalid keeper private key")
    .optional(),
  RUN_WORKER: z.string().optional().default("false"),
  // Email (mainnet-launch A4). `log` prints the message instead of sending it: development and
  // tests only. Production must send through Resend.
  EMAIL_DRIVER: z.enum(["log", "resend"]).default("log"),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  // Where the API is reached from a browser: the links in emails point here.
  PUBLIC_API_URL: z.string().url().optional(),
  // RPC budget. Base makes a block every 0.2 s, so a check every 15 s finds about 75 new blocks; one log
  // query of up to 200 (the public Base RPC's limit) covers that. A range below the blocks made in one
  // poll interval (5 a second) leaves the indexer behind after every check.
  POLL_INTERVAL_MS: z.coerce.number().int().min(1000).default(15000),
  SWEEP_INTERVAL_MS: z.coerce.number().int().min(5000).default(60000),
  LOG_BLOCK_RANGE: z.coerce.number().int().min(1).max(10000).default(200),
})
  .superRefine((v, ctx) => {
    const production = v.NODE_ENV === "production";
    if (production) {
      for (const key of PRODUCTION_REQUIRED) {
        if (v[key] === undefined) {
          ctx.addIssue({ code: "custom", path: [key], message: `${key} is required with NODE_ENV=production` });
        }
      }
      const key = v.DOCUMENT_ENCRYPTION_KEY;
      if (key !== undefined && !/^[0-9a-fA-F]{64}$/.test(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["DOCUMENT_ENCRYPTION_KEY"],
          message: "DOCUMENT_ENCRYPTION_KEY must be exactly 64 hex characters in production",
        });
      } else if (key !== undefined && key.toLowerCase() === EXAMPLE_ENCRYPTION_KEY) {
        ctx.addIssue({
          code: "custom",
          path: ["DOCUMENT_ENCRYPTION_KEY"],
          message: "DOCUMENT_ENCRYPTION_KEY is the public example key; generate a new one",
        });
      }
    }
    if (production && v.EMAIL_DRIVER !== "resend") {
      ctx.addIssue({ code: "custom", path: ["EMAIL_DRIVER"], message: "EMAIL_DRIVER must be resend with NODE_ENV=production" });
    }
    if (production && !v.PUBLIC_API_URL?.startsWith("https://")) {
      ctx.addIssue({
        code: "custom",
        path: ["PUBLIC_API_URL"],
        message: "PUBLIC_API_URL is required with NODE_ENV=production and must start with https://",
      });
    }
    if (production && v.STORAGE_DRIVER !== "s3") {
      ctx.addIssue({ code: "custom", path: ["STORAGE_DRIVER"], message: "STORAGE_DRIVER must be s3 with NODE_ENV=production" });
    }
    if (v.STORAGE_DRIVER === "s3") {
      for (const key of ["S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const) {
        if (v[key] === undefined) {
          ctx.addIssue({ code: "custom", path: [key], message: `${key} is required with STORAGE_DRIVER=s3` });
        }
      }
    }
    if (v.EMAIL_DRIVER === "resend") {
      for (const key of ["RESEND_API_KEY", "EMAIL_FROM"] as const) {
        if (v[key] === undefined) {
          ctx.addIssue({ code: "custom", path: [key], message: `${key} is required with EMAIL_DRIVER=resend` });
        }
      }
    }
    const chain = v.CHAIN_ID ?? BASE_SEPOLIA;
    const usdc = CIRCLE_USDC[chain];
    if (usdc && v.USDC_ADDRESS !== undefined && v.USDC_ADDRESS.toLowerCase() !== usdc.toLowerCase()) {
      ctx.addIssue({
        code: "custom",
        path: ["USDC_ADDRESS"],
        message: `USDC_ADDRESS must be Circle's USDC on chain ${chain} (${usdc})`,
      });
    }
    if (chain === BASE_MAINNET && v.INDICO_LEDGER_ADDRESS === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["INDICO_LEDGER_ADDRESS"],
        message: "INDICO_LEDGER_ADDRESS is required on chain 8453; there is no mainnet default",
      });
    }
  })
  .transform((v) => {
    const CHAIN_ID = v.CHAIN_ID ?? BASE_SEPOLIA;
    return {
      ...v,
      CHAIN_ID,
      RPC_URL: v.RPC_URL ?? DEFAULT_RPC[CHAIN_ID]!,
      INDICO_LEDGER_ADDRESS: v.INDICO_LEDGER_ADDRESS ?? TESTNET_LEDGER,
      USDC_ADDRESS: v.USDC_ADDRESS ?? CIRCLE_USDC[CHAIN_ID]!,
      DOCUMENT_ENCRYPTION_KEY: v.DOCUMENT_ENCRYPTION_KEY ?? EXAMPLE_ENCRYPTION_KEY,
      PUBLIC_API_URL: (v.PUBLIC_API_URL ?? `http://localhost:${v.PORT}`).replace(/\/+$/, ""),
    };
  });

export type Env = z.output<typeof envSchema>;

export function parseEnv(customEnv?: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(customEnv || process.env);
  if (!result.success) {
    const errorMessages = result.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ");
    throw new Error(`Environment validation failed: ${errorMessages}`);
  }
  return result.data;
}

export const env = parseEnv();
