import { guard } from "@/lib/http";
import { gradePending, logRun } from "@/lib/pipeline";

export const maxDuration = 300;

export async function POST() {
  return guard(async () => {
    const g = await gradePending(30);
    await logRun("manual", "grading", { graded: g.graded, ok: g.errors === 0, message: `${g.errors} errors, ${g.remaining} still pending` });
    return g;
  });
}
