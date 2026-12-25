import { describe, expect, it } from "vitest";
import { ValidationError } from "@/shared/lib/errors";
import {
  createPresignedDownloadUrl,
  createPresignedUploadUrl,
  detectMimeFromMagicBytes,
  generatePrivateObjectKey,
  MAX_UPLOAD_SIZE_BYTES,
  validateMagicBytes,
  validateUploadMetadata,
} from "@/shared/lib/r2";

const DUMMY_R2_ENV = {
  R2_ACCOUNT_ID: "testaccountid123",
  R2_ACCESS_KEY_ID: "testaccesskeyid",
  R2_SECRET_ACCESS_KEY: "testsecretaccesskeyvalue",
  R2_BUCKET_NAME: "serak-private-uploads",
};

describe("shared/lib/r2", () => {
  it("accepts valid upload metadata and rejects oversize, disallowed MIME, or mismatched extension", () => {
    expect(
      validateUploadMetadata({
        fileName: "surat-dokter.pdf",
        contentType: "application/pdf",
        sizeBytes: 1024,
      }),
    ).toEqual({ ext: "pdf", contentType: "application/pdf" });

    expect(
      validateUploadMetadata({
        fileName: "bukti.JPEG",
        contentType: "image/jpeg",
        sizeBytes: MAX_UPLOAD_SIZE_BYTES,
      }),
    ).toEqual({ ext: "jpg", contentType: "image/jpeg" });

    expect(() =>
      validateUploadMetadata({
        fileName: "besar.pdf",
        contentType: "application/pdf",
        sizeBytes: MAX_UPLOAD_SIZE_BYTES + 1,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      validateUploadMetadata({
        fileName: "kosong.pdf",
        contentType: "application/pdf",
        sizeBytes: 0,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      validateUploadMetadata({
        fileName: "xss.svg",
        contentType: "image/svg+xml",
        sizeBytes: 512,
      }),
    ).toThrow(ValidationError);

    expect(() =>
      validateUploadMetadata({
        fileName: "palsu.pdf",
        contentType: "image/png",
        sizeBytes: 512,
      }),
    ).toThrow(ValidationError);
  });

  it("validates real magic bytes for JPEG, PNG, WEBP, and PDF and rejects spoofed buffers", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
    ]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const pdf = new TextEncoder().encode("%PDF-1.7\n");
    const html = new TextEncoder().encode("<html><script>alert(1)</script>");
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);

    expect(detectMimeFromMagicBytes(jpeg)).toBe("image/jpeg");
    expect(detectMimeFromMagicBytes(png)).toBe("image/png");
    expect(detectMimeFromMagicBytes(webp)).toBe("image/webp");
    expect(detectMimeFromMagicBytes(pdf)).toBe("application/pdf");
    expect(detectMimeFromMagicBytes(html)).toBeNull();
    expect(detectMimeFromMagicBytes(exe)).toBeNull();

    expect(validateMagicBytes(pdf, "application/pdf")).toBe(true);
    expect(validateMagicBytes(html, "application/pdf")).toBe(false);
    expect(validateMagicBytes(exe, "image/jpeg")).toBe(false);
  });

  it("builds randomized UUID private keys without original filename or path traversal", () => {
    const key = generatePrivateObjectKey(
      "requests",
      "pdf",
      new Date("2026-12-25T00:00:00Z"),
    );

    expect(key).toMatch(
      /^requests\/2026\/12\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/,
    );
  });

  it("generates presigned upload & download URLs offline with TTL enforced in 5-15 minutes", async () => {
    const upload = await createPresignedUploadUrl(
      {
        scope: "tickets",
        fileName: "foto-mesin.png",
        contentType: "image/png",
        sizeBytes: 2048,
        env: DUMMY_R2_ENV,
      },
    );
    expect(upload.objectKey).toMatch(/^tickets\/\d{4}\/\d{2}\/.+\.png$/);
    expect(upload.uploadUrl).toContain("r2.cloudflarestorage.com");
    expect(upload.expiresInSeconds).toBe(600);

    const download = await createPresignedDownloadUrl(upload.objectKey, {
      env: DUMMY_R2_ENV,
    });
    expect(download.downloadUrl).toContain("r2.cloudflarestorage.com");
    expect(download.expiresInSeconds).toBe(600);

    await expect(
      createPresignedDownloadUrl(upload.objectKey, {
        expiresInSeconds: 60,
        env: DUMMY_R2_ENV,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      createPresignedDownloadUrl(upload.objectKey, {
        expiresInSeconds: 1800,
        env: DUMMY_R2_ENV,
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      createPresignedDownloadUrl("/leading-slash.pdf", {
        env: DUMMY_R2_ENV,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
