import { after } from "next/server";
import { extensionAuthorized } from "@/lib/extauth";
import { fail, guard } from "@/lib/http";
import { gradePending, ingest, logRun } from "@/lib/pipeline";
import { RawJob, Source } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BROWSER_SOURCES: Source[] = ["wttj", "indeed", "hellowork", "meteojob", "linkedin"];

interface Body {
  source: Source;
  jobs: RawJob[];
  status?: "ok" | "blocked" | "empty" | "error";
  message?: string;
  trigger?: "manual" | "extension";
}

export async function POST(req: Request) {
  if (!(await extensionAuthorized(req))) return fail("Unauthorized", 401);
  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body || !BROWSER_SOURCES.includes(body.source) || !Array.isArray(body.jobs)) return fail("Bad payload");

  return guard(async () => {
    const jobs = body.jobs.slice(0, 200).map((j) => ({ ...j, source: body.source }));
    const res = await ingest(jobs);
    await logRun(body.trigger === "manual" ? "manual" : "extension", body.source, {
      ...res,
      ok: body.status !== "blocked" && body.status !== "error",
      message: body.message?.slice(0, 300),
    });
    if (res.added) after(() => gradePending().then(() => undefined));
    return res;
  });
}
