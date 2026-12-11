import { describe, it, expect, vi, afterEach } from "vitest";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
describe("demo abuse protection", () => {
  it("bounds concurrency, releases slots and limits requests per minute", async () => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubEnv("VERCEL", "0");
    const { acquireRequest } = await import("../src/lib/server/rate-limit");
    const headers = new Headers();
    const releases = [
      acquireRequest(headers),
      acquireRequest(headers),
      acquireRequest(headers),
    ];
    expect(() => acquireRequest(headers)).toThrow(/Too many/);
    releases.forEach((release) => {
      release();
      release();
    });
    acquireRequest(headers)();
    acquireRequest(headers)();
    expect(() =>
      acquireRequest(new Headers({ "x-forwarded-for": "spoof" })),
    ).toThrow(/Too many/);
    vi.advanceTimersByTime(60_001);
    expect(() => acquireRequest(headers)()).not.toThrow();
  });
});
