import { guard } from "@/lib/http";
import { gradePending, runFranceTravail } from "@/lib/pipeline";

export const maxDuration = 300;

export async function POST() {
  return guard(async () => {
    const ft = await runFranceTravail("manual");
    const grading = await gradePending(20);
    return { franceTravail: ft, grading };
  });
}
