import NextAuth, { CredentialsSignin } from "next-auth";
import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  RATE_LIMITS,
  checkRateLimit,
  clearRateLimit,
  clientIpFrom,
  consumeRateLimit,
} from "@/lib/rate-limit";
import { getTokenVersion } from "@/lib/user-settings";

const credentialsSchema = z.object({
  email: z.string().email().trim().toLowerCase(),
  password: z.string().min(1).max(256),
});

/** Thrown when login is rate limited. The code ends up in a URL, so it says nothing sensitive. */
export class TooManyAttemptsError extends CredentialsSignin {
  code = "too_many_attempts";
}

export const enabledOAuthProviders = {
  google: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  github: Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET),
};

// Compared against when the email doesn't exist, so the response time doesn't reveal that.
let dummyHash: Promise<string> | undefined;
function getDummyHash() {
  dummyHash ??= bcrypt.hash("dummy-password-for-timing", 12);
  return dummyHash;
}

const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const TOKEN_VERSION_RECHECK_MS = 5 * 60 * 1000;

const providers: NextAuthConfig["providers"] = [
  Credentials({
    name: "Email and Password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(rawCredentials, request) {
      const parsed = credentialsSchema.safeParse(rawCredentials);
      if (!parsed.success) {
        return null;
      }
      const { email, password } = parsed.data;

      const ip = clientIpFrom(request.headers);
      const ipLimit = await consumeRateLimit(`login:ip:${ip}`, RATE_LIMITS.loginPerIp);
      if (!ipLimit.ok) throw new TooManyAttemptsError();

      const failureKey = `login:fail:${email}`;
      const accountLimit = await checkRateLimit(failureKey, RATE_LIMITS.loginFailuresPerAccount);
      if (!accountLimit.ok) throw new TooManyAttemptsError();

      // Explicit select: never load resume text or other columns we don't need here.
      const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, name: true, email: true, image: true, passwordHash: true },
      });

      const isValid = await bcrypt.compare(password, user?.passwordHash ?? (await getDummyHash()));
      if (!user || !user.passwordHash || !isValid) {
        await consumeRateLimit(failureKey, RATE_LIMITS.loginFailuresPerAccount);
        return null;
      }

      await clearRateLimit(failureKey);
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
      };
    },
  }),
];

if (enabledOAuthProviders.google) {
  providers.push(Google);
}

if (enabledOAuthProviders.github) {
  providers.push(GitHub);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Cast needed because Prisma 7 generates client to app/generated/prisma rather than @prisma/client
  adapter: PrismaAdapter(prisma as unknown as Parameters<typeof PrismaAdapter>[0]),
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
    updateAge: 24 * 60 * 60,
  },
  // Safe on Vercel and similar platforms that set the Host header. Elsewhere, set AUTH_URL.
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  providers,
  events: {
    // Google and GitHub have already confirmed the address of an account they sign in.
    async linkAccount({ user }) {
      if (!user.id) return;
      await prisma.user.updateMany({ where: { id: user.id, emailVerified: null }, data: { emailVerified: new Date() } });
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        token.id = user.id;
        token.tokenVersion = (await getTokenVersion(user.id)) ?? 0;
        token.tokenVersionCheckedAt = Date.now();
        return token;
      }

      // "Sign out everywhere" bumps the stored version; reject older tokens.
      const checkedAt = typeof token.tokenVersionCheckedAt === "number" ? token.tokenVersionCheckedAt : 0;
      if (typeof token.id === "string" && Date.now() - checkedAt > TOKEN_VERSION_RECHECK_MS) {
        const current = await getTokenVersion(token.id);
        if (current !== null) {
          if (current !== (token.tokenVersion ?? 0)) return null;
          token.tokenVersionCheckedAt = Date.now();
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
});
