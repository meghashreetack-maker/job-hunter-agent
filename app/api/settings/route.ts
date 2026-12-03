import { getSettings, saveSettings } from "@/lib/db";
import { guard } from "@/lib/http";
import { DEFAULT_SETTINGS, Settings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => ({ settings: await getSettings() }));
}

export async function PUT(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Partial<Settings>;
  return guard(async () => {
    const cur = await getSettings();
    const days = [1, 3, 7, 14, 31].includes(Number(b.publishedWithinDays)) ? (Number(b.publishedWithinDays) as Settings["publishedWithinDays"]) : cur.publishedWithinDays;
    const next: Settings = {
      keywords: Array.isArray(b.keywords) ? b.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 10) : cur.keywords,
      location: typeof b.location === "string" ? b.location.trim() : cur.location,
      ftDepartement: typeof b.ftDepartement === "string" ? b.ftDepartement.trim().slice(0, 3) : cur.ftDepartement,
      publishedWithinDays: days,
      sources: { ...cur.sources, ...(b.sources || {}) },
      scoreThreshold: Math.min(10, Math.max(1, Number(b.scoreThreshold ?? cur.scoreThreshold))),
      maxPerSource: Math.min(150, Math.max(10, Number(b.maxPerSource ?? cur.maxPerSource))),
      signature: typeof b.signature === "string" && b.signature.trim() ? b.signature.trim() : cur.signature || DEFAULT_SETTINGS.signature,
    };
    await saveSettings(next);
    return { settings: next };
  });
}
