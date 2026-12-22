import { NextResponse, type NextRequest } from "next/server";
import { consumeToken, hashToken, isWellFormedToken } from "@/lib/auth-tokens";
import { reportError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

/**
 * The link in the confirmation email. Confirming on GET means a mail scanner that opens the
 * link also confirms the address; that's acceptable, since only the mailbox received it.
 */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  let status: "verified" | "already" | "invalid" | "error" = "invalid";

  try {
    const userId = await consumeToken(token, "EMAIL_VERIFICATION");
    if (userId) {
      await prisma.user.updateMany({ where: { id: userId, emailVerified: null }, data: { emailVerified: new Date() } });
      status = "verified";
    } else if (isWellFormedToken(token)) {
      // An old or reused link: say so kindly if the address is confirmed anyway.
      const existing = await prisma.authToken.findUnique({
        where: { tokenHash: hashToken(token) },
        select: { user: { select: { emailVerified: true } } },
      });
      if (existing?.user.emailVerified) status = "already";
    }
  } catch (error) {
    reportError(error, { action: "verifyEmail" });
    status = "error";
  }

  const response = NextResponse.redirect(new URL(`/email-verified?status=${status}`, request.url));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
