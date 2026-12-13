import { test, expect } from "@playwright/test";
const result = {
  title: "Understanding the web",
  url: "https://example.com/article",
  domain: "example.com",
  wordCount: 1125,
  readingMinutes: 5,
  truncated: false,
  summary:
    "The web connects documents through links and delivers them using standard protocols. Browsers request resources from servers, interpret the results and present accessible documents to readers.",
  takeaways: [
    "Browsers request resources from web servers.",
    "Standard protocols allow different systems to communicate.",
    "Links connect documents across the public web.",
  ],
};
test("responsive layout, example selection and keyboard submission", async ({
  page,
}) => {
  await page.route("**/api/summarize", (route) =>
    route.fulfill({ json: result }),
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Less reading.More understanding.",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole("button", { name: "Summarize", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: /Paul Graham/ }).click();
  await expect(page.getByLabel("Webpage URL")).toHaveValue(
    "https://www.paulgraham.com/writes.html",
  );
  await page.getByLabel("Webpage URL").press("Enter");
  await expect(page.getByRole("heading", { name: result.title })).toBeVisible();
  await expect(page.getByText("1,125 words extracted")).toBeVisible();
  await expect(page.getByText("5 min original read")).toBeVisible();
  await expect(page.getByRole("link", { name: /example.com/ })).toHaveAttribute(
    "href",
    result.url,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Summarize another" }).click();
  await expect(page.getByLabel("Webpage URL")).toHaveValue("");
  await expect(page.getByLabel("Webpage URL")).toBeFocused();
});
test("shows loading skeletons, blocks duplicate requests and displays results", async ({
  page,
}) => {
  let finish!: () => void;
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await page.route("**/api/summarize", async (route) => {
    await waiting;
    await route.fulfill({ json: result });
  });
  await page.goto("/");
  await page.getByLabel("Webpage URL").fill("https://example.com/article");
  await page.getByRole("button", { name: "Summarize", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Creating your summary" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Summarizing" }),
  ).toBeDisabled();
  await expect(page.locator(".skeleton-title")).toBeVisible();
  finish();
  await expect(page.getByRole("heading", { name: result.title })).toBeVisible();
  await expect(page.getByRole("figure", { name: "Visual overview" })).toBeVisible();
  await expect(page.locator(".map-topic strong")).toHaveText(result.title);
  await expect(page.locator(".takeaways li")).toHaveCount(3);
  await expect(page.locator(".map-card p")).toHaveText(result.takeaways);
});
test("shows actionable failure and retries successfully", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/summarize", (route) =>
    ++calls === 1
      ? route.fulfill({
          status: 422,
          json: {
            error: {
              code: "EMPTY_CONTENT",
              message: "There isn’t enough readable text on this page.",
            },
          },
        })
      : route.fulfill({ json: result }),
  );
  await page.goto("/");
  await page.getByLabel("Webpage URL").fill("https://example.com");
  await page.getByRole("button", { name: "Summarize", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Summarization error" })
      .getByRole("alert"),
  ).toContainText("enough readable text");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: result.title })).toBeVisible();
});
test("follows system theme and supports light and dark overrides", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: /Theme: system/ }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.getByRole("button", { name: /Theme: light/ }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
test("handles unreachable network and malformed server responses", async ({
  page,
}) => {
  await page.route("**/api/summarize", (route) => route.abort("failed"));
  await page.goto("/");
  await page.getByLabel("Webpage URL").fill("https://example.com");
  await page.getByRole("button", { name: "Summarize", exact: true }).click();
  await expect(
    page
      .getByRole("region", { name: "Summarization error" })
      .getByRole("alert"),
  ).toContainText("Check your connection");
  await page.unroute("**/api/summarize");
  await page.route("**/api/summarize", (route) =>
    route.fulfill({ json: { nonsense: true } }),
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page
      .getByRole("region", { name: "Summarization error" })
      .getByRole("alert"),
  ).toContainText("couldn’t be displayed");
});

test("copies the brief and safely renders text that resembles markup", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as Window & { copiedText?: string }).copiedText = text;
        },
      },
    });
  });
  await page.route("**/api/summarize", (route) =>
    route.fulfill({
      json: {
        ...result,
        title: '<img src=x onerror="alert(1)"> A source title',
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel("Webpage URL").fill("https://example.com/article");
  await page.getByRole("button", { name: "Summarize", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /A source title/ }),
  ).toBeVisible();
  await expect(page.locator(".result img")).toHaveCount(0);
  await page.getByRole("button", { name: "Copy summary" }).click();
  await expect(
    page.getByRole("button", { name: "Copied", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as Window & { copiedText?: string }).copiedText,
    ),
  ).toContain(result.summary);
});
