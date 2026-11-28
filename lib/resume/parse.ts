import { normalizeWhitespace } from "@/lib/resume/pii";

export class ResumeParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResumeParseError";
  }
}

export type ParsedResume = {
  text: string;
  source: "pdf" | "docx" | "paste";
};

export async function parseResumeFile(
  buffer: Buffer,
  filename: string,
  mimeType: string | null,
): Promise<ParsedResume> {
  const lower = filename.toLowerCase();
  const mime = (mimeType ?? "").toLowerCase();

  if (mime.includes("pdf") || lower.endsWith(".pdf")) {
    try {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const extracted = await extractText(pdf, { mergePages: true });
      const text = normalizeWhitespace(extracted.text ?? "");
      if (text.length < 40) {
        throw new ResumeParseError("We could not read text from that PDF. It may be a scan — paste the text instead.");
      }
      return { text, source: "pdf" };
    } catch (error) {
      if (error instanceof ResumeParseError) throw error;
      throw new ResumeParseError("That PDF could not be parsed. Try exporting a text-based PDF, or paste your resume text.");
    }
  }

  if (mime.includes("wordprocessingml") || mime.includes("msword") || lower.endsWith(".docx")) {
    try {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      const text = normalizeWhitespace(result.value ?? "");
      if (text.length < 40) {
        throw new ResumeParseError("That DOCX looked empty. Paste your resume text instead.");
      }
      return { text, source: "docx" };
    } catch (error) {
      if (error instanceof ResumeParseError) throw error;
      throw new ResumeParseError("That DOCX could not be parsed. Save it as .docx again, or paste your resume text.");
    }
  }

  if (mime.startsWith("text/") || lower.endsWith(".txt") || lower.endsWith(".md")) {
    const text = normalizeWhitespace(buffer.toString("utf8"));
    if (text.length < 40) throw new ResumeParseError("That file looked too short to assess. Paste your resume text instead.");
    return { text, source: "paste" };
  }

  throw new ResumeParseError("Unsupported file type. Upload a PDF or DOCX, or paste your resume text.");
}
