import { createHash, randomBytes } from "node:crypto";
import type { AuthTokenType } from "@/app/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

export const TOKEN_TTL_MS: Record<AuthTokenType, number> = {
  EMAIL_VERIFICATION: 24 * 60 * 60 * 1000,
  PASSWORD_RESET: 30 * 60 * 1000,
};

/** 32 random bytes as base64url: always 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function generateRawToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function isWellFormedToken(raw: unknown): raw is string {
  return typeof raw === "string" && TOKEN_PATTERN.test(raw);
}

/** Creates a new link for the user. Any earlier link of the same type stops working. */
export async function issueToken(userId: string, type: AuthTokenType): Promise<string> {
  const raw = generateRawToken();
  await prisma.$transaction([
    prisma.authToken.deleteMany({ where: { userId, type } }),
    prisma.authToken.create({
      data: { userId, type, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + TOKEN_TTL_MS[type]) },
    }),
  ]);
  return raw;
}

/** Looks a token up without using it (for showing the reset form). */
export async function findValidToken(raw: unknown, type: AuthTokenType): Promise<{ id: string; userId: string } | null> {
  if (!isWellFormedToken(raw)) return null;
  const token = await prisma.authToken.findUnique({
    where: { tokenHash: hashToken(raw) },
    select: { id: true, userId: true, type: true, usedAt: true, expiresAt: true },
  });
  if (!token || token.type !== type || token.usedAt || token.expiresAt <= new Date()) return null;
  return { id: token.id, userId: token.userId };
}

/** Marks a token used. Returns its user only if this call was the one that used it. */
export async function consumeToken(raw: unknown, type: AuthTokenType): Promise<string | null> {
  const token = await findValidToken(raw, type);
  if (!token) return null;
  const { count } = await prisma.authToken.updateMany({
    where: { id: token.id, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  return count === 1 ? token.userId : null;
}
