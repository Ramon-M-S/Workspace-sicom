export const DEFAULT_TCC_FILE_MAX_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_CONFIGURABLE_TCC_FILE_SIZE_BYTES = 50 * 1024 * 1024;
export const MAX_TCC_MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export function parseTccFileMaxSize(value: string | undefined): number {
  if (value === undefined) return DEFAULT_TCC_FILE_MAX_SIZE_BYTES;
  if (!/^[1-9]\d*$/.test(value)) {
    throw new TypeError("TCC_FILE_MAX_SIZE_BYTES deve ser um inteiro positivo.");
  }
  const parsed = Number(value);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed > MAX_CONFIGURABLE_TCC_FILE_SIZE_BYTES
  ) {
    throw new TypeError(
      `TCC_FILE_MAX_SIZE_BYTES não pode exceder ${MAX_CONFIGURABLE_TCC_FILE_SIZE_BYTES}.`,
    );
  }
  return parsed;
}

export const TCC_FILE_MAX_SIZE_BYTES = parseTccFileMaxSize(
  process.env.TCC_FILE_MAX_SIZE_BYTES,
);
