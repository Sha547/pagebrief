import http from "node:http";
import https from "node:https";
import { Transform, type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { load, loadBuffer } from "cheerio";
import { AppError } from "./errors";
import { normalizeUrl, resolvePublicAddress } from "./url";

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_CONTENT = 40_000;
function byteLimit() {
  let size = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      size += chunk.length;
      callback(
        size > MAX_BYTES
          ? new AppError(
              413,
              "PAGE_TOO_LARGE",
              "That webpage is too large. Try a shorter article.",
            )
          : null,
        chunk,
      );
    },
  });
}

// The socket uses only a vetted IP. Host header and TLS certificate checks still use the original hostname.
async function fetchOne(
  url: URL,
  signal: AbortSignal,
): Promise<http.IncomingMessage> {
  const pinned = await resolvePublicAddress(url, signal);
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const request = transport.get(
      url,
      {
        signal,
        agent: false,
        headers: {
          "User-Agent": "Pagebrief/1.0 (public webpage summarizer)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "gzip, deflate, br",
        },
        lookup: (_host, options, callback) => {
          if (options.all) callback(null, [pinned]);
          else callback(null, pinned.address, pinned.family);
        },
      },
      resolve,
    );
    request.once("error", reject);
  });
}

export async function fetchHtml(input: URL) {
  const signal = AbortSignal.timeout(12_000);
  let url = input;
  try {
    for (let hop = 0; hop <= 3; hop++) {
      const response = await fetchOne(url, signal);
      const status = response.statusCode ?? 502;
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        if (hop === 3 || !response.headers.location)
          throw new AppError(
            422,
            "REDIRECT_LIMIT",
            "That website redirects too many times.",
          );
        url = normalizeUrl(new URL(response.headers.location, url).href);
        continue;
      }
      if (status < 200 || status >= 300) {
        response.destroy();
        throw new AppError(
          422,
          "WEBSITE_UNAVAILABLE",
          "The website couldn’t be read. It may be unavailable or block automated requests.",
        );
      }
      const type = response.headers["content-type"] ?? "";
      if (!/^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(type)) {
        response.destroy();
        throw new AppError(
          415,
          "UNSUPPORTED_CONTENT",
          "Please use an HTML webpage. PDFs, images and downloads aren’t supported.",
        );
      }
      if (Number(response.headers["content-length"]) > MAX_BYTES) {
        response.destroy();
        throw new AppError(
          413,
          "PAGE_TOO_LARGE",
          "That webpage is too large. Try a shorter article.",
        );
      }
      const encoding = response.headers["content-encoding"]?.toLowerCase();
      const decoder =
        encoding === "gzip"
          ? createGunzip()
          : encoding === "br"
            ? createBrotliDecompress()
            : encoding === "deflate"
              ? createInflate()
              : null;
      if (encoding && encoding !== "identity" && !decoder) {
        response.destroy();
        throw new AppError(
          415,
          "UNSUPPORTED_ENCODING",
          "That webpage uses an unsupported encoding.",
        );
      }
      const wireLimit = byteLimit();
      // Explicit error forwarding is needed because pipe() doesn't propagate source errors.
      response.on("error", (error) => wireLimit.destroy(error));
      let stream: Readable = response.pipe(wireLimit);
      if (decoder) {
        wireLimit.on("error", (error) => decoder.destroy(error));
        stream = stream.pipe(decoder);
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      try {
        for await (const chunk of stream) {
          const buffer = Buffer.from(chunk);
          bytes += buffer.length;
          if (bytes > MAX_BYTES)
            throw new AppError(
              413,
              "PAGE_TOO_LARGE",
              "That webpage is too large. Try a shorter article.",
            );
          chunks.push(buffer);
        }
      } finally {
        response.destroy();
        wireLimit.destroy();
        decoder?.destroy();
      }
      return { html: Buffer.concat(chunks), url };
    }
    throw new AppError(
      422,
      "REDIRECT_LIMIT",
      "That website redirects too many times.",
    );
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (signal.aborted)
      throw new AppError(
        504,
        "WEBSITE_TIMEOUT",
        "The website took too long to respond. Try again or choose another page.",
      );
    throw new AppError(
      422,
      "FETCH_FAILED",
      "We couldn’t read that website. Try another public article.",
    );
  }
}

export function extractContent(html: Buffer | string, url: URL) {
  const $ = typeof html === "string" ? load(html) : loadBuffer(html);
  const clean = (text: string) => text.replace(/\s+/g, " ").trim();
  const title = clean(
    $("meta[property='og:title']").attr("content") ||
      $("h1").first().text() ||
      $("title").text() ||
      url.hostname,
  ).slice(0, 300);
  $(
    "script, style, noscript, svg, nav, footer, header, aside, form, button, iframe, dialog, [hidden], [aria-hidden='true'], [role='navigation'], [role='banner'], [role='contentinfo'], .advertisement, .ads, .ad, .sidebar, .cookie-banner, .comments, #comments",
  ).remove();
  let root = $("article, main, [role='main']")
    .toArray()
    .sort((a, b) => $(b).text().length - $(a).text().length)[0];
  if (!root) root = $("body")[0];
  const container = $(root);
  // Preserve text boundaries between paragraphs and list items.
  container.find("br").replaceWith(" ");
  container
    .find("p, h1, h2, h3, h4, li, blockquote, pre, td, div, section")
    .append(" ");
  const fullText = clean(container.text());
  const wordCount = fullText ? fullText.split(/\s+/u).length : 0;
  if (wordCount < 80)
    throw new AppError(
      422,
      "EMPTY_CONTENT",
      "There isn’t enough readable text on this page. Try a public article; JavaScript-only pages and paywalls aren’t supported.",
    );
  return {
    title,
    text: fullText.slice(0, MAX_CONTENT),
    wordCount,
    readingMinutes: Math.max(1, Math.ceil(wordCount / 225)),
    truncated: fullText.length > MAX_CONTENT,
  };
}
// Cheerio's buffer loader respects HTML charset declarations.
export async function scrapePage(url: URL) {
  const page = await fetchHtml(url);
  return {
    ...extractContent(page.html, page.url),
    url: page.url.href,
    domain: page.url.hostname,
  };
}
