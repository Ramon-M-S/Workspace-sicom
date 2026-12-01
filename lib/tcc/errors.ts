export class TccApiError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 413,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "TccApiError";
  }
}