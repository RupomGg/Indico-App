import { describe, it, expect, vi, afterEach } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { createHash } from "crypto";
import { signV4, createS3Client } from "../../src/lib/s3.js";
import { StorageService, localBlobStore, type BlobStore } from "../../src/lib/storage.js";
import { NotFoundError } from "../../src/lib/errors.js";

const EMPTY_SHA = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

describe("signV4 (A5)", () => {
  it("matches AWS's published S3 GET Object example", () => {
    // docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html, "Example: GET Object".
    const auth = signV4({
      method: "GET",
      path: "/test.txt",
      headers: {
        host: "examplebucket.s3.amazonaws.com",
        range: "bytes=0-9",
        "x-amz-content-sha256": EMPTY_SHA,
        "x-amz-date": "20130524T000000Z",
      },
      region: "us-east-1",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    });
    expect(auth).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, " +
        "SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, " +
        "Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41"
    );
  });
});

type Call = { url: string; init: { method: string; headers: Record<string, string>; body?: Uint8Array } };

function fakeFetch(status: number, body = Buffer.alloc(0)) {
  const calls: Call[] = [];
  const fn = async (url: string, init: Call["init"]) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300, status, arrayBuffer: async () => new Uint8Array(body).buffer };
  };
  return { fn, calls };
}

const config = { bucket: "indico-docs", region: "us-east-2", accessKeyId: "AKID", secretAccessKey: "SECRET" };
const fixedNow = () => new Date("2026-12-14T15:04:05.678Z");

describe("createS3Client (A5)", () => {
  it("PUT goes to the bucket's virtual-hosted URL with the body hash and a signature", async () => {
    const f = fakeFetch(200);
    const bytes = Buffer.from("ciphertext");
    await createS3Client(config, f.fn, fixedNow).put("assets/u1/ab.enc", bytes);
    const { url, init } = f.calls[0]!;
    expect(url).toBe("https://indico-docs.s3.us-east-2.amazonaws.com/assets/u1/ab.enc");
    expect(init.method).toBe("PUT");
    expect(init.body).toBe(bytes);
    expect(init.headers["x-amz-date"]).toBe("20261214T150405Z");
    expect(init.headers["x-amz-content-sha256"]).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(init.headers["host"]).toBeUndefined();
    expect(init.headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKID\/20261214\/us-east-2\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/
    );
    expect(init.headers.authorization).not.toContain("SECRET");
  });

  it("signs the exact body: a different body gives a different hash and signature", async () => {
    const a = fakeFetch(200);
    const b = fakeFetch(200);
    await createS3Client(config, a.fn, fixedNow).put("k", Buffer.from("one"));
    await createS3Client(config, b.fn, fixedNow).put("k", Buffer.from("two"));
    expect(a.calls[0]!.init.headers["x-amz-content-sha256"]).not.toBe(b.calls[0]!.init.headers["x-amz-content-sha256"]);
    expect(a.calls[0]!.init.headers.authorization).not.toBe(b.calls[0]!.init.headers.authorization);
  });

  it("GET returns the bytes and signs the empty-body hash", async () => {
    const f = fakeFetch(200, Buffer.from("stored"));
    const got = await createS3Client(config, f.fn, fixedNow).get("agreements/m1/cd.enc");
    expect(got?.toString()).toBe("stored");
    expect(f.calls[0]!.init.method).toBe("GET");
    expect(f.calls[0]!.init.body).toBeUndefined();
    expect(f.calls[0]!.init.headers["x-amz-content-sha256"]).toBe(EMPTY_SHA);
  });

  it("GET of a missing object returns null", async () => {
    expect(await createS3Client(config, fakeFetch(404).fn, fixedNow).get("nope")).toBeNull();
  });

  it.each([403, 500, 503])("a %s answer throws, without the secret", async (status) => {
    const client = createS3Client(config, fakeFetch(status).fn, fixedNow);
    await expect(client.get("k")).rejects.toThrow(`answered ${status} on read`);
    await expect(client.put("k", Buffer.from("x"))).rejects.toThrow(`answered ${status} on write`);
    await expect(client.get("k")).rejects.not.toThrow("SECRET");
  });

  it("an S3-compatible endpoint uses path-style URLs", async () => {
    const f = fakeFetch(200);
    await createS3Client({ ...config, endpoint: "https://acct.r2.example.com/" }, f.fn, fixedNow).put("a/b.enc", Buffer.from("x"));
    expect(f.calls[0]!.url).toBe("https://acct.r2.example.com/indico-docs/a/b.enc");
  });

  it("encodes characters S3 requires encoded in each path segment", async () => {
    const f = fakeFetch(200);
    await createS3Client(config, f.fn, fixedNow).get("dir/a b(1)*.enc");
    expect(f.calls[0]!.url).toBe("https://indico-docs.s3.us-east-2.amazonaws.com/dir/a%20b%281%29%2A.enc");
  });
});

describe("StorageService on a blob store (A5)", () => {
  const original = StorageService.store;
  afterEach(() => {
    StorageService.store = original;
  });

  function memoryStore(): BlobStore & { data: Map<string, Buffer> } {
    const data = new Map<string, Buffer>();
    return {
      data,
      put: async (k, b) => void data.set(k, Buffer.from(b)),
      get: async (k) => data.get(k) ?? null,
    };
  }

  it("stores ciphertext, never the plaintext, and reads it back decrypted", async () => {
    const store = memoryStore();
    StorageService.store = store;
    const plain = Buffer.from("%PDF-1.4 secret contract");
    const { storageKey } = await StorageService.saveEncryptedFile("user1", "0xABCD", plain);
    expect(storageKey).toBe("assets/user1/abcd.enc");
    const stored = store.data.get(storageKey)!;
    expect(stored.includes(plain)).toBe(false);
    expect(await StorageService.readDecryptedFile(storageKey)).toEqual(plain);
  });

  it("a missing document is a 404, not a crash", async () => {
    StorageService.store = memoryStore();
    await expect(StorageService.readDecryptedFile("assets/x/none.enc")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("a store failure is passed on, not turned into a 404", async () => {
    StorageService.store = { put: vi.fn(), get: async () => Promise.reject(new Error("Document store answered 503 on read")) };
    await expect(StorageService.readRawCiphertext("k")).rejects.toThrow("503");
  });

  it("the local store writes nested keys and reads them back; a missing file is null", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "indico-store-"));
    try {
      const store = localBlobStore(root);
      await store.put("agreements/m1/x.enc", Buffer.from("abc"));
      expect((await store.get("agreements/m1/x.enc"))?.toString()).toBe("abc");
      expect(await store.get("agreements/m1/none.enc")).toBeNull();
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
