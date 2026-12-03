import { getCv, saveCv } from "@/lib/db";
import { extractCvText } from "@/lib/cv";
import { fail, guard } from "@/lib/http";

export const dynamic = "force-dynamic";
const MAX_ATTACH = 700 * 1024; // keep the stored original small enough for Redis + email

export async function GET() {
  return guard(async () => {
    const cv = await getCv();
    return { cv: cv ? { fileName: cv.fileName, uploadedAt: cv.uploadedAt, chars: cv.text.length, preview: cv.text.slice(0, 1500), attachable: Boolean(cv.fileBase64) } : null };
  });
}

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") || 0) > 5.5 * 1024 * 1024) return fail("CV must be under 5 MB");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail("No file uploaded");
  if (file.size > 5 * 1024 * 1024) return fail("CV must be under 5 MB");
  return guard(async () => {
    const text = await extractCvText(file);
    if (text.length < 200) throw new Error("Could not read enough text from this CV (is it a scanned image?). Try a text-based PDF or .docx.");
    const buf = Buffer.from(await file.arrayBuffer());
    await saveCv({
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      text,
      uploadedAt: new Date().toISOString(),
      fileBase64: buf.length <= MAX_ATTACH ? buf.toString("base64") : undefined,
    });
    return { ok: true, chars: text.length, attachable: buf.length <= MAX_ATTACH };
  });
}
