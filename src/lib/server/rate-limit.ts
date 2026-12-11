import { createHash } from "node:crypto";
import { AppError } from "./errors";

const WINDOW = 60_000;
const clients = new Map<string, { count: number; expires: number }>();
let windowStart = Date.now();
let globalRequests = 0;
let active = 0;

export function acquireRequest(headers: Headers): () => void {
  const now = Date.now();
  if (now - windowStart >= WINDOW) {
    windowStart = now;
    globalRequests = 0;
  }
  // Trust a platform-overwritten identity header only on Vercel. Local requests share a bucket.
  const identity =
    process.env.VERCEL === "1"
      ? headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
      : "local";
  const key = createHash("sha256").update(identity).digest("hex");
  for (const [id, entry] of clients)
    if (entry.expires <= now) clients.delete(id);
  const bucket = clients.get(key) ?? { count: 0, expires: now + WINDOW };
  if (
    globalRequests >= 20 ||
    bucket.count >= 5 ||
    active >= 3 ||
    (!clients.has(key) && clients.size >= 1000)
  ) {
    throw new AppError(
      429,
      "RATE_LIMITED",
      "Too many requests. Please wait a minute and try again.",
    );
  }
  bucket.count++;
  globalRequests++;
  active++;
  clients.set(key, bucket);
  let released = false;
  return () => {
    if (!released) {
      active--;
      released = true;
    }
  };
}
