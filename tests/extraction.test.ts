import { describe, it, expect } from "vitest";
import { extractContent } from "../src/lib/server/scrape";
const paragraph =
  "The observatory collects measurements of distant stars. Researchers compare the observations over many years to understand their changing brightness. ";
const url = new URL("https://example.com/science");
describe("HTML extraction", () => {
  it("prefers main content, removes clutter and preserves text boundaries", () => {
    const html = `<html><head><title>Fallback</title><meta property="og:title" content="Star &amp; sky"></head><body><nav>Navigation poison</nav><main><h1>Science</h1><p>${paragraph.repeat(6)}</p><div>First</div><div>Second</div><aside>Ads poison</aside><script>alert('poison')</script><div hidden>Hidden poison</div></main><footer>Footer poison</footer></body></html>`;
    const result = extractContent(html, url);
    expect(result.title).toBe("Star & sky");
    expect(result.text).toContain("First Second");
    expect(result.text).not.toMatch(/poison|Navigation|Footer|alert/);
    expect(result.wordCount).toBe(result.text.split(" ").length);
    expect(result.readingMinutes).toBe(Math.ceil(result.wordCount / 225));
    expect(result.truncated).toBe(false);
  });
  it("uses the full extracted word count even when AI input is truncated", () => {
    const result = extractContent(
      `<article><p>${paragraph.repeat(500)}</p></article>`,
      url,
    );
    expect(result.text).toHaveLength(40_000);
    expect(result.wordCount).toBeGreaterThan(9000);
    expect(result.truncated).toBe(true);
  });
  it("supports simple body-only articles and buffer input", () => {
    const result = extractContent(
      Buffer.from(`<html><body><p>${paragraph.repeat(5)}</p></body></html>`),
      url,
    );
    expect(result.title).toBe("example.com");
    expect(result.wordCount).toBeGreaterThan(80);
  });
  it.each([
    "<html></html>",
    "<main>Too short</main>",
    "<script>Lots of code</script>",
  ])("rejects empty or insufficient content", (html) => {
    expect(() => extractContent(html, url)).toThrow(/enough readable text/);
  });
});
