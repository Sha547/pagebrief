import { describe, it, expect, vi } from "vitest";
import {
  normalizeUrl,
  isPublicAddress,
  resolvePublicAddress,
} from "../src/lib/server/url";

describe("URL validation", () => {
  it("adds HTTPS, canonicalizes the host and drops fragments", () => {
    expect(normalizeUrl("  Example.COM/article#heading  ").href).toBe(
      "https://example.com/article",
    );
    expect(normalizeUrl("http://example.com:80/path").href).toBe(
      "http://example.com/path",
    );
  });
  it.each(["", null, {}, "https://", "http://a b.com", "x".repeat(2049)])(
    "rejects malformed input %s",
    (url) => expect(() => normalizeUrl(url)).toThrow(),
  );
  it.each([
    "file:///etc/passwd",
    "ftp://example.com",
    "javascript:alert(1)",
    "https://user:pass@example.com",
    "http://example.com:8080",
    "http://localhost",
    "http://localhost.",
    "http://foo.local",
    "http://service.internal",
    "http://metadata.google.internal",
    "http://foo",
    "http://127.1",
    "http://0x7f000001",
    "http://2130706433",
    "http://[::1]",
  ])("rejects unsafe URL %s", (url) =>
    expect(() => normalizeUrl(url)).toThrow(),
  );
});
describe("address classification", () => {
  it.each([
    "127.0.0.1",
    "10.1.1.1",
    "172.16.4.3",
    "192.168.0.1",
    "169.254.169.254",
    "100.100.100.200",
    "0.0.0.0",
    "224.0.0.1",
    "240.0.0.1",
    "192.0.2.1",
    "198.18.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "fc00::1",
    "fe80::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:8.8.8.8",
    "2001:db8::1",
    "2002:7f00:1::",
    "64:ff9b::a00:1",
    "::127.0.0.1",
    "::8.8.8.8",
    "4000::1",
    "3fff::1",
    "not-an-ip",
  ])("blocks special address %s", (address) =>
    expect(isPublicAddress(address)).toBe(false),
  );
  it.each(["93.184.216.34", "1.1.1.1", "2606:4700:4700::1111"])(
    "permits global address %s",
    (address) => expect(isPublicAddress(address)).toBe(true),
  );
  it("rejects mixed public and private DNS answers", async () => {
    const resolver = vi.fn().mockResolvedValue([
      { address: "1.1.1.1", family: 4 },
      { address: "10.0.0.1", family: 4 },
    ]);
    await expect(
      resolvePublicAddress(
        normalizeUrl("https://example.com"),
        AbortSignal.timeout(1000),
        resolver,
      ),
    ).rejects.toMatchObject({ code: "BLOCKED_URL" });
  });
  it("returns the vetted IP for socket pinning", async () => {
    const address = { address: "93.184.216.34", family: 4 };
    await expect(
      resolvePublicAddress(
        normalizeUrl("https://example.com"),
        AbortSignal.timeout(1000),
        async () => [address],
      ),
    ).resolves.toEqual(address);
  });
  it("fails closed on DNS failure, empty answers and timeout", async () => {
    const url = normalizeUrl("https://example.com");
    await expect(
      resolvePublicAddress(url, AbortSignal.timeout(100), async () => []),
    ).rejects.toMatchObject({ code: "BLOCKED_URL" });
    await expect(
      resolvePublicAddress(url, AbortSignal.timeout(100), async () => {
        throw new Error("private detail");
      }),
    ).rejects.toMatchObject({ status: 422, code: "DNS_FAILED" });
    await expect(
      resolvePublicAddress(url, AbortSignal.abort(), async () => []),
    ).rejects.toMatchObject({ status: 504 });
  });
});
