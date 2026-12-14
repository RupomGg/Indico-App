import fs from "fs";
import path from "path";
import { env } from "../config/env.js";
import { encryptAes256Gcm, decryptAes256Gcm, generateSecureToken } from "./crypto.js";
import { BadRequestError, NotFoundError, PayloadTooLargeError } from "./errors.js";
import { createS3Client } from "./s3.js";

/** Where encrypted documents live: the local disk (development) or S3 (A5; required in production). */
export interface BlobStore {
  put(key: string, bytes: Uint8Array): Promise<void>;
  /** The stored bytes, or null when nothing is stored at that key. */
  get(key: string): Promise<Buffer | null>;
}

export function localBlobStore(root: string): BlobStore {
  return {
    async put(key, bytes) {
      const fullPath = path.join(root, key);
      await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.promises.writeFile(fullPath, bytes);
    },
    async get(key) {
      try {
        return await fs.promises.readFile(path.join(root, key));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw e;
      }
    },
  };
}

function storeFromEnv(): BlobStore {
  if (env.STORAGE_DRIVER === "s3") {
    return createS3Client({
      bucket: env.S3_BUCKET!,
      region: env.S3_REGION!,
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      endpoint: env.S3_ENDPOINT,
    });
  }
  return localBlobStore(path.resolve(process.cwd(), env.STORAGE_LOCAL_PATH));
}

export interface UploadSession {
  uploadId: string;
  userId: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  createdAt: number;
  expiresAt: number;
  uploadedFile?: {
    buffer: Buffer;
    fileName: string;
    mimeType: string;
    uploadedAt: number;
  };
}

// In-memory registry for presigned upload sessions (TTL: 15 minutes)
const uploadSessions = new Map<string, UploadSession>();
const UPLOAD_TTL_MS = 15 * 60 * 1000;
export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB (PRD §4.2 A-01)

export class StorageService {
  /** Replaceable in tests. */
  static store: BlobStore = storeFromEnv();

  /**
   * Allocates a presigned upload session (PRD §4.2 A-02).
   */
  static createUploadSession(
    userId: string,
    params: { fileName: string; fileSizeBytes: number; mimeType: string }
  ): { uploadId: string; uploadUrl: string; expiresAt: string; maxSizeBytes: number } {
    if (params.fileSizeBytes <= 0) {
      throw new BadRequestError("File size must be greater than zero bytes");
    }

    if (params.fileSizeBytes > MAX_FILE_SIZE_BYTES) {
      throw new PayloadTooLargeError("File exceeds maximum allowed size of 20 MB");
    }

    const uploadId = generateSecureToken(24);
    const now = Date.now();
    const expiresAt = now + UPLOAD_TTL_MS;

    uploadSessions.set(uploadId, {
      uploadId,
      userId,
      fileName: params.fileName,
      fileSizeBytes: params.fileSizeBytes,
      mimeType: params.mimeType,
      createdAt: now,
      expiresAt,
    });

    return {
      uploadId,
      uploadUrl: `/api/v1/assets/upload/${uploadId}`,
      expiresAt: new Date(expiresAt).toISOString(),
      maxSizeBytes: MAX_FILE_SIZE_BYTES,
    };
  }

  /**
   * Stores raw uploaded file buffer temporarily against an active upload session.
   */
  static storeUploadedBuffer(
    uploadId: string,
    userId: string,
    buffer: Buffer,
    fileName: string,
    mimeType: string
  ): void {
    const session = uploadSessions.get(uploadId);
    if (!session) {
      throw new NotFoundError("Upload session not found or expired");
    }

    if (session.userId !== userId) {
      throw new BadRequestError("Upload session belongs to a different user");
    }

    if (Date.now() > session.expiresAt) {
      uploadSessions.delete(uploadId);
      throw new BadRequestError("Upload session has expired");
    }

    if (buffer.length === 0) {
      throw new BadRequestError("Empty file uploaded");
    }

    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      throw new PayloadTooLargeError("File exceeds maximum allowed size of 20 MB");
    }

    session.uploadedFile = {
      buffer,
      fileName,
      mimeType,
      uploadedAt: Date.now(),
    };
  }

  /**
   * Retrieves uploaded file buffer from session and removes the session.
   */
  static getUploadedFile(uploadId: string): { buffer: Buffer; fileName: string; mimeType: string } {
    const session = uploadSessions.get(uploadId);
    if (!session || !session.uploadedFile) {
      throw new NotFoundError(
        "No uploaded file found for this session ID. Please upload file bytes first."
      );
    }

    if (Date.now() > session.expiresAt) {
      uploadSessions.delete(uploadId);
      throw new BadRequestError("Upload session has expired");
    }

    const file = session.uploadedFile;
    uploadSessions.delete(uploadId);
    return file;
  }

  /**
   * Encrypts and writes file buffer to permanent storage at rest using AES-256-GCM.
   */
  static async saveEncryptedFile(
    userId: string,
    docHash: string,
    rawBytes: Buffer
  ): Promise<{ storageKey: string; encryptedBytes: Buffer }> {
    const sanitizedHash = docHash.toLowerCase().replace(/^0x/, "");
    const relativeKey = `assets/${userId}/${sanitizedHash}.enc`;
    const encryptedBytes = await this.saveEncryptedAt(relativeKey, rawBytes);
    return {
      storageKey: relativeKey,
      encryptedBytes,
    };
  }

  /**
   * Encrypts `rawBytes` with AES-256-GCM and stores them at `relativeKey`.
   */
  static async saveEncryptedAt(relativeKey: string, rawBytes: Buffer): Promise<Buffer> {
    const encryptedBytes = encryptAes256Gcm(rawBytes, env.DOCUMENT_ENCRYPTION_KEY);
    await this.store.put(relativeKey, encryptedBytes);
    return encryptedBytes;
  }

  /**
   * Reads raw ciphertext from the store.
   */
  static async readRawCiphertext(storageKey: string): Promise<Buffer> {
    const bytes = await this.store.get(storageKey);
    if (!bytes) {
      throw new NotFoundError("Document storage file not found");
    }
    return bytes;
  }

  /**
   * Reads the encrypted file and decrypts it into plaintext buffer.
   */
  static async readDecryptedFile(storageKey: string): Promise<Buffer> {
    const ciphertext = await this.readRawCiphertext(storageKey);
    return decryptAes256Gcm(ciphertext, env.DOCUMENT_ENCRYPTION_KEY);
  }
}

/** The file type from its first bytes, never from its name: PDF, PNG or JPEG, else unknown. */
export function detectFileType(buffer: Buffer): { mime: string; ext: string } {
  if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { mime: "image/png", ext: "png" };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("utf8") === "%PDF-") {
    return { mime: "application/pdf", ext: "pdf" };
  }
  return { mime: "application/octet-stream", ext: "bin" };
}
