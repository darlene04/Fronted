export async function readOracleText(value: unknown): Promise<string | null> {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "string") {
    return value;
  }

  if (Buffer.isBuffer(value)) {
    return value.toString("utf8");
  }

  if (typeof value === "object" && value !== null && Symbol.asyncIterator in value) {
    const chunks: Buffer[] = [];

    for await (const chunk of value as AsyncIterable<Buffer | string>) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    return Buffer.concat(chunks).toString("utf8");
  }

  return String(value);
}
