import { describe, expect, it } from "vitest";
import { getAuthEnv, getDbEnv, getR2Env } from "@/shared/lib/env";

describe("shared/lib/env", () => {
  it("rejects missing or invalid DATABASE_URL", () => {
    expect(() => getDbEnv({})).toThrow();
    expect(() => getDbEnv({ DATABASE_URL: "http://example.com" })).toThrow();

    const parsed = getDbEnv({
      DATABASE_URL: "postgresql://user:pass@localhost:5432/serak?sslmode=require",
    });
    expect(parsed.DATABASE_URL).toContain("postgresql://");
  });

  it("rejects short BETTER_AUTH_SECRET and validates valid auth env", () => {
    expect(() =>
      getAuthEnv({
        BETTER_AUTH_SECRET: "too-short",
        BETTER_AUTH_URL: "http://localhost:3000",
      }),
    ).toThrow();

    const validSecret = "a".repeat(32);
    const parsed = getAuthEnv({
      BETTER_AUTH_SECRET: validSecret,
      BETTER_AUTH_URL: "http://localhost:3000",
    });
    expect(parsed.BETTER_AUTH_SECRET).toBe(validSecret);
    expect(parsed.BETTER_AUTH_URL).toBe("http://localhost:3000");
  });

  it("rejects incomplete Cloudflare R2 env and accepts complete config", () => {
    expect(() =>
      getR2Env({
        R2_ACCOUNT_ID: "acc-1",
        R2_ACCESS_KEY_ID: "key-1",
        R2_SECRET_ACCESS_KEY: "sec-1",
      }),
    ).toThrow();

    const parsed = getR2Env({
      R2_ACCOUNT_ID: "acc-1",
      R2_ACCESS_KEY_ID: "key-1",
      R2_SECRET_ACCESS_KEY: "sec-1",
      R2_BUCKET_NAME: "serak-private-uploads",
    });
    expect(parsed.R2_BUCKET_NAME).toBe("serak-private-uploads");
  });
});
