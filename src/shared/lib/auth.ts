import { eq } from "drizzle-orm";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { getAuthEnv } from "@/shared/lib/env";
import { hashPassword, verifyPassword } from "@/shared/lib/password";

export function toInternalAuthEmail(
  nik: string,
  email?: string | null,
): string {
  const normalizedEmail = email?.trim().toLowerCase();
  if (normalizedEmail) {
    return normalizedEmail;
  }
  const normalizedNik = nik.trim().toLowerCase();
  return `${normalizedNik}@internal.serak.local`;
}

function createAuthInstance() {
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = getAuthEnv();
  const db = getDb();

  return betterAuth({
    secret: BETTER_AUTH_SECRET,
    baseURL: BETTER_AUTH_URL,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      password: {
        hash: hashPassword,
        verify: async ({ hash, password }) => verifyPassword(hash, password),
      },
    },
    plugins: [
      username({
        minUsernameLength: 2,
        maxUsernameLength: 32,
        usernameValidator: (value) => /^[a-zA-Z0-9._/-]+$/.test(value),
      }),
      nextCookies(),
    ],
    session: {
      expiresIn: 60 * 60 * 8, // 8 jam
      updateAge: 60 * 15, // rolling refresh tiap 15 menit
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
    },
    databaseHooks: {
      session: {
        create: {
          before: async (sessionData) => {
            const [employee] = await db
              .select({ status: schema.employees.status })
              .from(schema.employees)
              .where(eq(schema.employees.authUserId, sessionData.userId))
              .limit(1);

            if (!employee || employee.status !== "active") {
              return false;
            }

            return { data: sessionData };
          },
        },
      },
    },
  });
}

let authInstance: ReturnType<typeof createAuthInstance> | null = null;

export function getAuth() {
  if (!authInstance) {
    authInstance = createAuthInstance();
  }
  return authInstance;
}
