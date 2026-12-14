import { createHash, createHmac } from "crypto";

/**
 * Minimal S3 client for the document store (mainnet-launch A5): PUT and GET of one object, signed
 * with AWS Signature Version 4. Works with AWS S3 and with S3-compatible stores (S3_ENDPOINT).
 */
export interface S3Config {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** For an S3-compatible store; path-style URLs are used. Omit for AWS (virtual-hosted URLs). */
  endpoint?: string | undefined;
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: Uint8Array }
) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;

const sha256Hex = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();

/** RFC 3986 encoding as S3 expects, one path segment at a time. */
const encodeSegment = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

/**
 * The SigV4 Authorization header for a request without a query string. `headers` must already
 * hold host, x-amz-date and x-amz-content-sha256; every header given is signed.
 */
export function signV4(p: {
  method: string;
  path: string;
  headers: Record<string, string>;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}): string {
  const amzDate = p.headers["x-amz-date"]!;
  const day = amzDate.slice(0, 8);
  const names = Object.keys(p.headers).map((h) => h.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(p.headers).map(([k, v]) => [k.toLowerCase(), v]));
  const canonicalHeaders = names.map((h) => `${h}:${lower[h]!.trim()}\n`).join("");
  const signedHeaders = names.join(";");
  const canonicalRequest = [p.method, p.path, "", canonicalHeaders, signedHeaders, lower["x-amz-content-sha256"]].join("\n");
  const scope = `${day}/${p.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac("AWS4" + p.secretAccessKey, day), p.region), "s3"), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  return `AWS4-HMAC-SHA256 Credential=${p.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

export function createS3Client(
  config: S3Config,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  now: () => Date = () => new Date()
) {
  const base = config.endpoint
    ? new URL(`${config.endpoint.replace(/\/+$/, "")}/${encodeSegment(config.bucket)}`)
    : new URL(`https://${config.bucket}.s3.${config.region}.amazonaws.com`);

  async function send(method: "PUT" | "GET", key: string, body?: Uint8Array) {
    const path = `${base.pathname.replace(/\/+$/, "")}/${key.split("/").map(encodeSegment).join("/")}`;
    const headers: Record<string, string> = {
      host: base.host,
      "x-amz-date": now().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""),
      "x-amz-content-sha256": sha256Hex(body ?? ""),
    };
    const authorization = signV4({ method, path, headers, ...config });
    // fetch sets Host from the URL itself; the value is the one signed.
    const { host: _host, ...sent } = headers;
    const init: { method: string; headers: Record<string, string>; body?: Uint8Array } = {
      method,
      headers: { ...sent, authorization },
    };
    if (body) init.body = body;
    return fetchImpl(`${base.protocol}//${base.host}${path}`, init);
  }

  return {
    async put(key: string, bytes: Uint8Array): Promise<void> {
      const res = await send("PUT", key, bytes);
      if (!res.ok) throw new Error(`Document store answered ${res.status} on write`);
    },
    /** The object's bytes, or null when it does not exist. */
    async get(key: string): Promise<Buffer | null> {
      const res = await send("GET", key);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Document store answered ${res.status} on read`);
      return Buffer.from(await res.arrayBuffer());
    },
  };
}
