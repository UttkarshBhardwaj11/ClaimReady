/**
 * Best-effort PII stripping before any resume text leaves the server for an
 * LLM provider. This is intentionally conservative: false positives are
 * cheaper than leaking a name, email, phone, or address.
 */
export function redactPII(input: string): string {
  let text = input.replace(/\r\n?/g, "\n");

  text = text.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[EMAIL]");
  text = text.replace(/(?:https?:\/\/|www\.)[^\s)]+/gi, "[LINK]");
  text = text.replace(/linkedin\.com\/[^\s)]+/gi, "[LINK]");

  // Phone numbers in common international / North American shapes.
  text = text.replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g, (match) => {
    const digits = match.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15 ? "[PHONE]" : match;
  });

  // Street addresses, e.g. "221B Baker Street, London".
  text = text.replace(
    /\b\d{1,5}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,4}\s+(?:Street|St|Road|Rd|Avenue|Ave|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl)\b\.?/gi,
    "[ADDRESS]",
  );

  const lines = text.split("\n");
  for (let index = 0; index < Math.min(lines.length, 8); index += 1) {
    const line = lines[index].trim();
    if (!line) continue;

    const labelled = line.match(/^(?:name|full name)\s*[:\-]\s*(.+)$/i);
    if (labelled && looksLikeName(labelled[1])) {
      lines[index] = line.replace(labelled[1], "[NAME]");
      break;
    }
    if (looksLikeName(line)) {
      lines[index] = "[NAME]";
      break;
    }
  }

  return lines.join("\n");
}

function looksLikeName(value: string): boolean {
  const cleaned = value.trim();
  if (cleaned.length < 3 || cleaned.length > 60) return false;
  if (/[@\d(){}\[\]:/]/.test(cleaned)) return false;
  const words = cleaned.split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;
  return words.every((word) => /^[A-Z][a-zA-Z.'-]+$/.test(word));
}

export function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
