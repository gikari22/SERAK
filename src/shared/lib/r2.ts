import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getR2Env, type R2Env } from "@/shared/lib/env";
import { ValidationError } from "@/shared/lib/errors";

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MIN_PRESIGN_TTL_SECONDS = 300; // 5 menit
export const DEFAULT_PRESIGN_TTL_SECONDS = 600; // 10 menit
export const MAX_PRESIGN_TTL_SECONDS = 900; // 15 menit

export const ALLOWED_UPLOAD_TYPES = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "application/pdf": ["pdf"],
} as const;

export type AllowedUploadMime = keyof typeof ALLOWED_UPLOAD_TYPES;
export type UploadScope = "requests" | "tickets";

export interface UploadMetadataInput {
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface ValidatedUploadMeta {
  ext: string;
  contentType: AllowedUploadMime;
}

export interface PresignUploadInput extends UploadMetadataInput {
  scope: UploadScope;
  expiresInSeconds?: number;
  now?: Date;
  env?: R2Env;
}

export interface PresignDownloadOptions {
  expiresInSeconds?: number;
  env?: R2Env;
}

function isAllowedMime(value: string): value is AllowedUploadMime {
  return value in ALLOWED_UPLOAD_TYPES;
}

function assertValidTtl(ttl: number): number {
  if (
    !Number.isInteger(ttl) ||
    ttl < MIN_PRESIGN_TTL_SECONDS ||
    ttl > MAX_PRESIGN_TTL_SECONDS
  ) {
    throw new ValidationError(
      `Masa berlaku signed URL harus di antara ${MIN_PRESIGN_TTL_SECONDS} dan ${MAX_PRESIGN_TTL_SECONDS} detik`,
    );
  }
  return ttl;
}

export function validateUploadMetadata(
  input: UploadMetadataInput,
): ValidatedUploadMeta {
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    throw new ValidationError("Ukuran file tidak valid atau kosong");
  }
  if (input.sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
    throw new ValidationError("Ukuran file melebihi batas maksimal 5 MB");
  }

  const normalizedMime = input.contentType.trim().toLowerCase();
  if (!isAllowedMime(normalizedMime)) {
    throw new ValidationError(
      "Tipe file tidak diizinkan. Hanya JPG, PNG, WEBP, dan PDF",
    );
  }

  const rawExt = path.extname(input.fileName.trim()).replace(".", "").toLowerCase();
  const allowedExts: readonly string[] = ALLOWED_UPLOAD_TYPES[normalizedMime];
  if (!rawExt || !allowedExts.includes(rawExt)) {
    throw new ValidationError(
      "Ekstensi file tidak sesuai dengan tipe konten yang diizinkan",
    );
  }

  const canonicalExt = rawExt === "jpeg" ? "jpg" : rawExt;
  return {
    ext: canonicalExt,
    contentType: normalizedMime,
  };
}

export function detectMimeFromMagicBytes(
  bytes: Uint8Array,
): AllowedUploadMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return "image/webp";
  }

  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  ) {
    return "application/pdf";
  }

  return null;
}

export function validateMagicBytes(
  bytes: Uint8Array,
  expectedMime: AllowedUploadMime,
): boolean {
  return detectMimeFromMagicBytes(bytes) === expectedMime;
}

export function generatePrivateObjectKey(
  scope: UploadScope,
  ext: string,
  now: Date = new Date(),
): string {
  const cleanExt = ext.trim().toLowerCase().replace(/^\.+/, "");
  if (!/^[a-z0-9]+$/.test(cleanExt)) {
    throw new ValidationError("Ekstensi objek penyimpanan tidak valid");
  }
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${scope}/${year}/${month}/${randomUUID()}.${cleanExt}`;
}

function createR2Client(env: R2Env): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
  });
}

function assertSafeObjectKey(objectKey: string): string {
  const trimmed = objectKey.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.includes("..")) {
    throw new ValidationError("Object key lampiran tidak valid");
  }
  return trimmed;
}

export async function createPresignedUploadUrl(
  input: PresignUploadInput,
): Promise<{ objectKey: string; uploadUrl: string; expiresInSeconds: number }> {
  const validated = validateUploadMetadata({
    fileName: input.fileName,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
  });
  const expiresInSeconds = assertValidTtl(
    input.expiresInSeconds ?? DEFAULT_PRESIGN_TTL_SECONDS,
  );
  const env = input.env ?? getR2Env();
  const objectKey = generatePrivateObjectKey(
    input.scope,
    validated.ext,
    input.now,
  );

  const client = createR2Client(env);
  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: objectKey,
    ContentType: validated.contentType,
    ContentLength: input.sizeBytes,
  });

  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: expiresInSeconds,
  });

  return { objectKey, uploadUrl, expiresInSeconds };
}

export async function createPresignedDownloadUrl(
  objectKey: string,
  options: PresignDownloadOptions = {},
): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
  const safeKey = assertSafeObjectKey(objectKey);
  const expiresInSeconds = assertValidTtl(
    options.expiresInSeconds ?? DEFAULT_PRESIGN_TTL_SECONDS,
  );
  const env = options.env ?? getR2Env();

  const client = createR2Client(env);
  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: safeKey,
  });

  const downloadUrl = await getSignedUrl(client, command, {
    expiresIn: expiresInSeconds,
  });

  return { downloadUrl, expiresInSeconds };
}
