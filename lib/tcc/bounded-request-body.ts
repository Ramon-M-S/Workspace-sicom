import { TccApiError } from "./errors";

export async function readBoundedRequestBody(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<Uint8Array> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError("O limite do corpo da requisição é inválido.");
  }
  if (!body) return new Uint8Array();

  const reader = body.getReader();
  const result = new Uint8Array(maxBytes);
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > maxBytes - totalBytes) {
        await reader.cancel().catch(() => undefined);
        throw new TccApiError(
          413,
          "O corpo do upload excede o limite permitido.",
        );
      }
      result.set(value, totalBytes);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  return result.subarray(0, totalBytes);
}
