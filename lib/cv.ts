import "server-only";

export async function extractCvText(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(buf);
    const { text } = await extractText(pdf, { mergePages: true });
    return tidy(text as string);
  }
  if (name.endsWith(".docx") || file.type.includes("wordprocessingml")) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buf) });
    return tidy(value);
  }
  if (name.endsWith(".txt") || name.endsWith(".md")) return tidy(new TextDecoder().decode(buf));
  throw new Error("Unsupported CV format — upload a PDF or Word (.docx) file. Old .doc files must be re-saved as .docx.");
}

const tidy = (s: string) => s.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
