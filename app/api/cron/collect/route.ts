import { bearer, safeEqual } from "@/lib/session";
import { fail, guard } from "@/lib/http";
import { gradePending, logRun, prune, runFranceTravail } from "@/lib/pipeline";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Called by Vercel Cron twice a day (see vercel.json). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(bearer(req), secret)) return fail("Unauthorized", 401);
  return guard(async () => {
    const ft = await runFranceTravail("cron");
    const g = await gradePending(40);
    const pruned = await prune();
    await logRun("cron", "grading", { graded: g.graded, ok: g.errors === 0, message: `${g.errors} errors, ${g.remaining} still pending, ${pruned} pruned` });
    return { franceTravail: ft, grading: g, pruned };
  });
}
