import { z } from "zod";
import { summarizeContent, requireApiKey } from "./ai";
import { AppError, publicError } from "./errors";
import { acquireRequest } from "./rate-limit";
import { scrapePage } from "./scrape";
import { normalizeUrl } from "./url";

const bodySchema = z.object({ url: z.string() }).strict();
async function readBody(request: Request): Promise<unknown> {
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    throw new AppError(
      415,
      "INVALID_CONTENT_TYPE",
      "Send a JSON request with a webpage URL.",
    );
  if (Number(request.headers.get("content-length")) > 4096)
    throw new AppError(413, "REQUEST_TOO_LARGE", "The request is too large.");
  const reader = request.body?.getReader();
  if (!reader)
    throw new AppError(400, "INVALID_REQUEST", "A webpage URL is required.");
  const signal = AbortSignal.timeout(5000);
  const abort = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", abort, { once: true });
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (signal.aborted)
        throw new AppError(
          408,
          "REQUEST_TIMEOUT",
          "The request took too long.",
        );
      if (done) break;
      size += value.byteLength;
      if (size > 4096)
        throw new AppError(
          413,
          "REQUEST_TOO_LARGE",
          "The request is too large.",
        );
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      400,
      "INVALID_JSON",
      "The request must contain valid JSON.",
    );
  } finally {
    signal.removeEventListener("abort", abort);
    void reader.cancel().catch(() => {});
  }
}

export async function handleSummarize(request: Request): Promise<Response> {
  let release: (() => void) | undefined;
  const headers = { "Cache-Control": "no-store" };
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      throw new AppError(
        403,
        "ORIGIN_REJECTED",
        "Requests must come from this website.",
      );
    release = acquireRequest(request.headers);
    const body = bodySchema.safeParse(await readBody(request));
    if (!body.success)
      throw new AppError(
        400,
        "INVALID_REQUEST",
        "Provide a JSON object with a single url field.",
      );
    const url = normalizeUrl(body.data.url);
    requireApiKey();
    const page = await scrapePage(url);
    const summary = await summarizeContent(page.title, page.text);
    return Response.json(
      {
        title: page.title,
        url: page.url,
        domain: page.domain,
        wordCount: page.wordCount,
        readingMinutes: page.readingMinutes,
        truncated: page.truncated,
        ...summary,
      },
      { headers },
    );
  } catch (error) {
    const safe = publicError(error);
    return Response.json(
      { error: { code: safe.code, message: safe.message } },
      {
        status: safe.status,
        headers: {
          ...headers,
          ...(safe.status === 429 ? { "Retry-After": "60" } : {}),
        },
      },
    );
  } finally {
    release?.();
  }
}
