import { beforeEach, describe, it, expect, vi } from "vitest";
import { AppError } from "../src/lib/server/errors";
vi.mock("../src/lib/server/scrape", () => ({ scrapePage: vi.fn() }));
vi.mock("../src/lib/server/ai", () => ({
  summarizeContent: vi.fn(),
  requireApiKey: vi.fn(),
}));
vi.mock("../src/lib/server/rate-limit", () => ({ acquireRequest: vi.fn() }));
import { handleSummarize } from "../src/lib/server/handler";
import { scrapePage } from "../src/lib/server/scrape";
import { summarizeContent, requireApiKey } from "../src/lib/server/ai";
import { acquireRequest } from "../src/lib/server/rate-limit";
const release = vi.fn();
const request = (
  body: string = JSON.stringify({ url: "https://example.com/article" }),
  headers: Record<string, string> = {},
) =>
  new Request("https://pagebrief.example/api/summarize", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(acquireRequest).mockReturnValue(release);
});
describe("POST /api/summarize", () => {
  it("returns validated output and omits extracted source text", async () => {
    vi.mocked(scrapePage).mockResolvedValue({
      title: "Example",
      text: "private raw text",
      url: "https://example.com/article",
      domain: "example.com",
      wordCount: 500,
      readingMinutes: 3,
      truncated: false,
    });
    vi.mocked(summarizeContent).mockResolvedValue({
      summary: "Summary content",
      takeaways: ["One", "Two", "Three"],
    });
    const response = await handleSummarize(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      wordCount: 500,
      summary: "Summary content",
    });
    expect(release).toHaveBeenCalledOnce();
  });
  it.each([
    "{",
    "null",
    "{}",
    '{"url":42}',
    '{"url":"https://example.com", "extra":1}',
  ])("returns 400 for malformed requests", async (body) => {
    const response = await handleSummarize(request(body));
    expect(response.status).toBe(400);
    expect(scrapePage).not.toHaveBeenCalled();
  });
  it("rejects internal URLs before scraping", async () => {
    expect(
      (await handleSummarize(request('{"url":"http://127.0.0.1"}'))).status,
    ).toBe(400);
    expect(scrapePage).not.toHaveBeenCalled();
  });
  it("rejects cross-origin requests", async () => {
    expect(
      (
        await handleSummarize(
          request(undefined, { origin: "https://attacker.example" }),
        )
      ).status,
    ).toBe(403);
    expect(acquireRequest).not.toHaveBeenCalled();
  });
  it("requires JSON and bounds body bytes", async () => {
    expect(
      (await handleSummarize(request("test", { "content-type": "text/plain" })))
        .status,
    ).toBe(415);
    expect((await handleSummarize(request("x".repeat(4097)))).status).toBe(413);
    expect(
      (await handleSummarize(request("{}", { "content-length": "5000" })))
        .status,
    ).toBe(413);
  });
  it("fails early without configuration", async () => {
    vi.mocked(requireApiKey).mockImplementation(() => {
      throw new AppError(503, "AI_NOT_CONFIGURED", "Missing configuration");
    });
    expect((await handleSummarize(request())).status).toBe(503);
    expect(scrapePage).not.toHaveBeenCalled();
  });
  it.each([413, 415, 422, 429, 502, 504])(
    "preserves expected failure status %s and releases capacity",
    async (status) => {
      vi.mocked(scrapePage).mockRejectedValue(
        new AppError(status, "EXPECTED", "Safe message"),
      );
      const response = await handleSummarize(request());
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({
        error: { code: "EXPECTED", message: "Safe message" },
      });
      if (status === 429)
        expect(response.headers.get("retry-after")).toBe("60");
      expect(release).toHaveBeenCalledOnce();
    },
  );
  it("hides unexpected server error details", async () => {
    vi.mocked(scrapePage).mockRejectedValue(
      new Error("SECRET environment details"),
    );
    const response = await handleSummarize(request());
    expect(response.status).toBe(500);
    expect(await response.text()).not.toMatch(/SECRET|environment|stack/);
  });
  it("returns a retry hint on abuse throttling", async () => {
    vi.mocked(acquireRequest).mockImplementation(() => {
      throw new AppError(429, "RATE_LIMITED", "Please wait");
    });
    const response = await handleSummarize(request());
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(scrapePage).not.toHaveBeenCalled();
  });
});
