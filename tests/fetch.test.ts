import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { gzipSync } from "node:zlib";
import https from "node:https";
import { lookup } from "node:dns/promises";
import { beforeEach, describe, it, expect, vi } from "vitest";
vi.mock("node:dns/promises", () => ({ lookup: vi.fn() }));
vi.mock("node:https", () => ({ default: { get: vi.fn() } }));
import { fetchHtml } from "../src/lib/server/scrape";
function reply(
  body: string | Buffer,
  statusCode = 200,
  headers: Record<string, string> = { "content-type": "text/html" },
) {
  return Object.assign(Readable.from([Buffer.from(body)]), {
    statusCode,
    headers,
  });
}
function respond(...responses: ReturnType<typeof reply>[]) {
  for (const response of responses)
    vi.mocked(https.get).mockImplementationOnce(((
      _url: unknown,
      _options: unknown,
      callback: (response: unknown) => void,
    ) => {
      queueMicrotask(() => callback(response));
      return new EventEmitter();
    }) as typeof https.get);
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(lookup).mockResolvedValue([
    { address: "93.184.216.34", family: 4 },
  ] as never);
});
describe("secure HTML fetcher", () => {
  it("pins socket DNS while keeping the hostname in the request URL", async () => {
    respond(reply("<html>safe</html>"));
    const result = await fetchHtml(new URL("https://example.com/article"));
    expect(result.html.toString()).toContain("safe");
    const [url, options] = vi.mocked(https.get).mock.calls[0];
    expect(String(url)).toBe("https://example.com/article");
    const config = options as https.RequestOptions;
    expect(config.agent).toBe(false);
    const callback = vi.fn();
    // Invoke the exact lookup supplied to Node; no second DNS query can occur at connection time.
    const pinnedLookup = config.lookup as (
      host: string,
      options: { all: boolean },
      cb: (...args: unknown[]) => void,
    ) => void;
    pinnedLookup("example.com", { all: false }, callback);
    expect(callback).toHaveBeenCalledWith(null, "93.184.216.34", 4);
    pinnedLookup("example.com", { all: true }, callback);
    expect(callback).toHaveBeenLastCalledWith(null, [
      { address: "93.184.216.34", family: 4 },
    ]);
    expect(lookup).toHaveBeenCalledOnce();
  });
  it("blocks a redirect to metadata before another socket opens", async () => {
    respond(
      reply("", 302, { location: "http://169.254.169.254/latest/meta-data" }),
    );
    await expect(
      fetchHtml(new URL("https://example.com")),
    ).rejects.toMatchObject({ code: "BLOCKED_URL" });
    expect(https.get).toHaveBeenCalledOnce();
  });
  it("rechecks DNS for redirect destinations", async () => {
    respond(reply("", 302, { location: "https://other.example/article" }));
    vi.mocked(lookup)
      .mockResolvedValueOnce([{ address: "93.184.216.34", family: 4 }] as never)
      .mockResolvedValueOnce([{ address: "10.0.0.1", family: 4 }] as never);
    await expect(
      fetchHtml(new URL("https://example.com")),
    ).rejects.toMatchObject({ code: "BLOCKED_URL" });
    expect(https.get).toHaveBeenCalledOnce();
  });
  it("follows relative redirects and limits redirect chains", async () => {
    respond(reply("", 302, { location: "/article" }), reply("content"));
    expect((await fetchHtml(new URL("https://example.com"))).url.href).toBe(
      "https://example.com/article",
    );
    respond(
      ...Array.from({ length: 4 }, () =>
        reply("", 302, { location: "/again" }),
      ),
    );
    await expect(
      fetchHtml(new URL("https://example.com")),
    ).rejects.toMatchObject({ code: "REDIRECT_LIMIT" });
  });
  it.each([
    ["application/pdf", 200, "UNSUPPORTED_CONTENT"],
    ["text/html", 403, "WEBSITE_UNAVAILABLE"],
  ])("rejects unsuitable responses", async (type, status, code) => {
    respond(
      reply("content", status as number, { "content-type": type as string }),
    );
    await expect(
      fetchHtml(new URL("https://example.com")),
    ).rejects.toMatchObject({ code });
  });
  it("bounds declared, streamed and decompressed sizes", async () => {
    for (const response of [
      reply("", 200, {
        "content-type": "text/html",
        "content-length": "3000000",
      }),
      reply("x".repeat(2_100_000)),
      reply(gzipSync("x".repeat(2_100_000)), 200, {
        "content-type": "text/html",
        "content-encoding": "gzip",
      }),
    ]) {
      respond(response);
      await expect(
        fetchHtml(new URL("https://example.com")),
      ).rejects.toMatchObject({ status: 413 });
    }
  });
  it("handles supported compressed HTML", async () => {
    respond(
      reply(gzipSync("<html>read me</html>"), 200, {
        "content-type": "text/html",
        "content-encoding": "gzip",
      }),
    );
    expect(
      (await fetchHtml(new URL("https://example.com"))).html.toString(),
    ).toBe("<html>read me</html>");
  });
});
