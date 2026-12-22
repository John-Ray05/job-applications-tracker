import { auth } from "@/auth";
import { reportError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { getAiConsent } from "@/lib/user-settings";

/** SEC-08: lets a signed-in user download everything stored about them as JSON. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }
  const userId = session.user.id;

  try {
    const [user, applications, accounts, consent] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true, emailVerified: true, image: true, resumeFileName: true, resumeText: true, createdAt: true, updatedAt: true },
      }),
      prisma.jobApplication.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: { company: true, role: true, status: true, location: true, salary: true, jobUrl: true, appliedAt: true, notes: true, jobDescription: true, coverLetter: true, createdAt: true, updatedAt: true },
      }),
      // Provider names only; never export OAuth tokens.
      prisma.account.findMany({ where: { userId }, select: { provider: true, createdAt: true } }),
      getAiConsent(userId),
    ]);

    const body = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        profile: user,
        signInMethods: accounts,
        aiConsentAt: consent.status === "granted" ? consent.at : null,
        applications,
      },
      null,
      2
    );
    const date = new Date().toISOString().slice(0, 10);
    return new Response(body, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="job-tracker-export-${date}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    const ref = reportError(error, { action: "exportAccount", userId });
    return Response.json({ error: `Export failed. (Reference: ${ref})` }, { status: 500 });
  }
}
