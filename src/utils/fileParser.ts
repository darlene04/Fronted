import fs from "node:fs/promises";
import path from "node:path";
import pdfParse from "pdf-parse";

export async function parseUploadedFile(filePath: string, mimeType?: string): Promise<string> {
  const extension = path.extname(filePath).toLowerCase();

  if (mimeType === "application/pdf" || extension === ".pdf") {
    const buffer = await fs.readFile(filePath);
    const parsed = await pdfParse(buffer);
    return parsed.text.trim();
  }

  return (await fs.readFile(filePath, "utf8")).trim();
}
