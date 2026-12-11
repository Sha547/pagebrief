export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}
export function publicError(error: unknown): AppError {
  return error instanceof AppError
    ? error
    : new AppError(
        500,
        "INTERNAL_ERROR",
        "Something went wrong. Please try again.",
      );
}
