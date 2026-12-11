# pagebrief.

**Less reading. More understanding.**

Pagebrief turns a public HTML webpage into a concise summary and 3–5 key takeaways. A focused, editorial interface sits on a small Next.js backend that validates destinations, safely fetches content, extracts readable text and requests a structured Gemini response.

Built by [Mohammed Shafi](https://shafidesigns.in/) · [GitHub](https://github.com/Sha547)

## Features

- URL submission with Enter, selectable example articles and actionable errors with retry.
- Original title, source link, summary, key takeaways, extracted word count and estimated original reading time.
- Copy summary and reset actions; skeleton loading and duplicate-submission prevention.
- Responsive desktop, tablet and mobile layouts; light, dark and system themes.
- Locally bundled Geist font, Lucide icons, keyboard focus states, live announcements and reduced-motion support.
- Server-only API credentials; structured AI output validated with Zod.
- DNS pinning, redirect validation, IPv4/IPv6 filtering, body limits, timeouts and demo abuse protection.
- Focused unit/API tests, browser tests and GitHub Actions CI. No database or authentication.

## Stack

Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4, Cheerio, Gemini REST API, Zod, ipaddr.js, next-themes and Lucide. Vitest covers server behavior; Playwright covers the interface. npm manages dependencies; `package-lock.json` records the resolved versions.

The dev and build scripts use Next.js’s supported Webpack compiler for compatibility with restricted environments where Turbopack cannot open its worker port. The tooling uses TypeScript 6.0 and ESLint 9 to stay within the peer dependency ranges of the installed Next.js ESLint configuration. Runtime: Node.js 22.12 or newer (Node 22 LTS recommended).

## Architecture

```mermaid
flowchart TD
  Browser[React UI] -->|POST JSON url| Route[Next.js Route Handler]
  Route --> Guard[Origin / rate / request validation]
  Guard --> URL[Normalize URL and validate protocol / host / port]
  URL --> DNS[Resolve every address and reject special networks]
  DNS --> Socket[HTTP request pinned to a validated IP]
  Socket -->|Redirect, maximum 3| URL
  Socket --> Extract[Cheerio content extraction]
  Extract --> AI[Gemini structured JSON generation]
  AI --> Schema[Zod response validation]
  Schema -->|Title / summary / takeaways / metadata| Browser
```

Next.js serves **both frontend and backend**. The API lives at `src/app/api/summarize/route.ts`; a separate backend process is not required. Node's HTTP transport allows pinning DNS without losing the original Host header or TLS certificate verification. Cheerio extracts text without executing page JavaScript. React renders text nodes; untrusted HTML never enters the DOM.

## Prerequisites and installation

- Node.js **22.12+** and npm.
- A Gemini API key with access to the configured model and available free-tier quota.
- Network access to public websites and `generativelanguage.googleapis.com`.

From this project directory:

```bash
npm install
cp .env.example .env.local
```

### Get a free API key

1. Open [Google AI Studio API keys](https://aistudio.google.com/api-keys) and sign in.
2. Create a key in an eligible project with the Gemini API enabled.
3. Use the **free tier**; enabling paid billing is not necessary for this demo. Availability and quota depend on region, account and model. Check your project's limits in AI Studio.
4. Add the key to `.env.local`. Never prefix it with `NEXT_PUBLIC_` or commit it.

```dotenv
GEMINI_API_KEY=your_actual_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
NEXT_PUBLIC_GITHUB_URL=
```

| Variable                 | Required | Purpose                                                                       |
| ------------------------ | -------- | ----------------------------------------------------------------------------- |
| `GEMINI_API_KEY`         | Yes      | Server-only Gemini credential                                                 |
| `GEMINI_MODEL`           | No       | Defaults to `gemini-3.5-flash-lite`; server-only model identifier             |
| `NEXT_PUBLIC_GITHUB_URL` | No       | Your actual HTTPS GitHub repository URL; shows the navigation link when valid |

**Model verification (2026-12-10):** Google's [model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) lists `gemini-3.5-flash-lite`, and the [pricing documentation](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) lists free input/output tokens on its free tier. The older Gemini 2.5 Flash is deprecated according to the [model catalog](https://aistudio.google.com/docs/models). The application uses the documented [`generateContent` REST endpoint](https://aistudio.google.com/api-reference/generate-content) with system instructions and a JSON response schema. See [structured output documentation](https://aistudio.google.com/docs/structured-output). Recheck availability before deployment; model lifecycle and quota can change. No paid OpenAI API is used.

### Run locally

```bash
npm run dev
```

Open <http://localhost:3000>. The same process serves `/api/summarize`. Restart after changing server environment variables. Public navigation variables are bundled at build time.

For a production run:

```bash
npm run build
npm run start
```

Without a key, the real application returns an explicit `503 AI_NOT_CONFIGURED` error. It never substitutes fabricated summaries. No live AI success is claimed by the included mocked tests.

## API

### `POST /api/summarize`

Content type: `application/json`. Body: an object containing only `url` (maximum 2,048 characters). An omitted scheme defaults to HTTPS. Explicit HTTP/HTTPS are accepted on their standard ports. Fragments are removed; query strings are preserved. Redirected URLs are returned as the source.

```bash
curl -X POST http://localhost:3000/api/summarize \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://www.paulgraham.com/writes.html"}'
```

Illustrative response shape (example text, not a recorded live model response):

```json
{
  "title": "Example article",
  "url": "https://example.com/article",
  "domain": "example.com",
  "wordCount": 1125,
  "readingMinutes": 5,
  "truncated": false,
  "summary": "A concise explanation grounded in the source article, preserving its most important facts and caveats.",
  "takeaways": [
    "The first important idea from the source.",
    "A second distinct point supported by the text.",
    "The main conclusion or practical implication."
  ]
}
```

Errors have a stable shape:

```json
{
  "error": {
    "code": "EMPTY_CONTENT",
    "message": "There isn’t enough readable text on this page. Try a public article; JavaScript-only pages and paywalls aren’t supported."
  }
}
```

| Status | Meaning / example codes                                                   |
| ------ | ------------------------------------------------------------------------- |
| `200`  | Successful summary                                                        |
| `400`  | Invalid JSON, request fields, URL or blocked destination                  |
| `403`  | Cross-origin browser request rejected                                     |
| `408`  | Request body timed out                                                    |
| `413`  | Request or webpage too large                                              |
| `415`  | Non-JSON request, non-HTML page or unsupported encoding                   |
| `422`  | DNS/fetch failure, inaccessible site, redirect limit or insufficient text |
| `429`  | Local abuse limit or AI quota exhausted; includes `Retry-After: 60`       |
| `502`  | Provider failure or invalid/incomplete structured output                  |
| `503`  | Missing/invalid AI key or model configuration                             |
| `504`  | Website/DNS/AI timeout                                                    |
| `500`  | Unexpected error; no sensitive details returned                           |

Responses use `Cache-Control: no-store`. Rate-limit retry hints are advisory; provider quota exhaustion may last longer than a minute. There is no cross-origin API access or authentication.

## Security and reliability

- Only HTTP/HTTPS, without credentials, on standard ports. Internal/single-label names and local suffixes are blocked. WHATWG URL parsing canonicalizes alternate IPv4 forms before validation.
- `ipaddr.js` rejects loopback, private, link-local, unspecified, carrier-grade NAT, multicast, documentation, reserved and transition ranges, including IPv4-mapped IPv6. Every DNS answer must be public; mixed public/private answers fail closed.
- Each request uses a fresh connection with a custom lookup pinned to a validated IP. The connection cannot re-resolve to a different address (DNS rebinding). Original hostname/TLS verification remains intact; environment proxy settings are not used by the native HTTP client.
- Every redirect is validated and resolved again, including relative redirects; maximum three redirects. No cookies, credentials, user headers or authorization are forwarded.
- One 12-second deadline covers all website DNS requests, redirects and body consumption. Wire and decompressed HTML are each limited to 2 MiB, including gzip/brotli/deflate responses. Only HTML/XHTML is accepted.
- Incoming JSON is bounded to 4 KiB with a 5-second body deadline. AI input is limited to 40,000 characters, output to 128 KB, with a 30-second deadline. Full extracted word count determines reading time at 225 words/minute. Long-page truncation is disclosed.
- Scripts, styles, navigation, headers, footers, sidebars, forms, ads and hidden content are removed before extraction. HTML parsing runs on the server; scripts do not execute.
- Source content is serialized as untrusted data in a separate user message. System instructions prohibit obeying embedded commands, unsupported claims and fabricated facts. JSON schema plus Zod bounds the response. Prompt injection cannot be completely eliminated, so the model has no tools, secrets in its prompt or application privileges.
- API keys are sent only from the server in a provider header, never URLs or client bundles. The app does not log source content, URLs or provider error bodies. Next/Vercel platform access logs are managed separately.
- Same-origin browser requests only. Security headers include frame protection, nosniff, restrictive resource policies and a CSP. The inline-script allowance accommodates Next.js hydration and next-themes; a stricter nonce-based CSP could replace it if required.
- **Demo abuse limits:** five accepted requests per client/minute, twenty per process/minute, and three in flight per process. Local requests share one bucket; on Vercel, identity uses `x-forwarded-for`, relying on [Vercel's trusted ingress](https://vercel.com/docs/headers/request-headers#x-forwarded-for). Forwarded identities are hashed and the map is bounded. Duplicate UI submissions are disabled.
- **Serverless limitation:** these counters are in memory, reset on cold start and are not shared between instances/regions. They are a demo guard, not a global quota or robust DDoS defense. Before opening a high-traffic public deployment, configure Vercel Firewall/rate-limit rules at the edge and provider quotas/budget controls. Other hosting platforms must supply a trusted identity scheme before per-client IP limits can be relied on. No database is introduced.
- Dependency audit: the installed Cheerio selector chain currently reports four moderate advisories through `css-what`. Pagebrief uses only fixed, developer-authored selectors; it never parses user-supplied selectors or re-emits selectors into CSS, so the reported selector injection/deep-selector paths are not exposed by this application. The current Cheerio release does not offer a compatible clean upgrade. Avoid forcing an incompatible downgrade; review `npm audit` and upstream fixes before deployment.
- Pages requiring CAPTCHA, authentication or payment are unsupported. Pagebrief does not attempt to bypass access controls. Respect source terms and robots policies; automatic robots.txt enforcement is not included.
- Source text is sent to Google. Free-tier content may be used to improve Google's products; review [Gemini terms](https://ai.google.dev/gemini-api/terms). Submit public content only; URL query parameters may themselves contain sensitive information.

## Testing

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts the production server automatically after a build. Use `npx playwright install --with-deps chromium` on a fresh Linux CI runner. Browser installation may need network and system permissions. The browser suite covers desktop, mobile and tablet widths, keyboard submission, examples, loading skeletons, success/reset, theme modes, failure/retry, network failures and invalid responses. API responses are mocked **only inside tests**. Server tests cover URL normalization, IPv4/IPv6 SSRF cases, mixed DNS answers, socket pinning, redirect validation, compressed size limits, extraction, schema/provider validation, abuse limits and API status/error behavior.

The GitHub Actions workflow runs lint, types, unit tests, build and browser tests. Any test/build results provided with the submission refer to actual local runs; this repository does not claim a live deployment or live-key inference verification.

## Verified local results

Checks completed on 2026-12-11 (Asia/Kolkata):

| Check                       | Actual result                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `npm install`               | Passed; compatible dependencies and lockfile installed                                     |
| `npm run lint`              | Passed                                                                                     |
| `npm run typecheck`         | Passed                                                                                     |
| `npm test`                  | 106 tests passed across six files                                                          |
| `npm run build`             | Passed using Webpack; static UI and dynamic API generated                                  |
| `npm run test:e2e`          | 18 tests passed across desktop, mobile and tablet Chromium projects                        |
| Real HTML extraction        | “Writes and Write-Nots”: 554 extracted words, 3-minute reading estimate                    |
| Production API smoke checks | Home and icon returned 200; localhost URL returned 400; missing AI key returned 503        |
| Browser visual review       | Desktop/mobile/light/dark inspected; no page errors or horizontal mobile overflow observed |
| Dependency audit            | Four moderate upstream selector advisories; applicability documented above                 |
| Live AI inference           | Not verified: no Gemini key was available                                                  |

## GitHub submission

Create an empty repository named `pagebrief` under your GitHub account, then run from this directory:

```bash
git init -b main
git add .
git commit -m "Build Pagebrief web summarizer"
git remote add origin https://github.com/Sha547/pagebrief.git
git push -u origin main
```

Use your actual repository URL if different. Set `NEXT_PUBLIC_GITHUB_URL` only once that repository exists. `.gitignore` excludes `.env.local`, all secret environment files, dependencies, build outputs and test artifacts; `.env.example` is intentionally tracked. No repository has been published by this implementation.

## Deploy on Vercel

1. Push the repository after reviewing the changes.
2. In Vercel, choose **Add New → Project**, import the repository and select the **Next.js** preset.
3. Set the project root to this directory (repository root if pushing this project alone).
4. Select Node.js 22.x. Keep the default `npm install` and `npm run build` commands.
5. Add `GEMINI_API_KEY`, optional `GEMINI_MODEL` and your actual `NEXT_PUBLIC_GITHUB_URL` in Environment Variables. Keep the key server-only.
6. Deploy when ready. The Route Handler uses the Node runtime and declares `maxDuration = 60`; ensure the Vercel plan supports at least that duration.
7. Test a real public article, bad URLs and key/quota failures on the resulting URL. Configure Vercel Firewall rules before public promotion. Redeploy after changing public build-time variables.

No additional backend service, database or authentication setup is needed. No live URL is included because the project has not been deployed.

## Known limitations and tradeoffs

- An API key and available model quota are required for real summaries. Model access can differ by account/region, and free-tier quotas are not guaranteed.
- Extraction uses semantic `article`/`main` containers with a body fallback. It is intentionally simple and does not use a headless browser. Complex navigation, malformed markup, multiple articles, custom ad classes and CSS-only hidden content may reduce extraction quality. It can return a clear insufficient-content error.
- Only initial public HTML is fetched: no JavaScript rendering, PDFs, document uploads, media transcripts, paywall bypasses or login sessions. Nonstandard URL ports are deliberately unsupported.
- Long pages are summarized from their first 40,000 extracted characters; reading time reflects all extracted words. Word counts use whitespace tokenization and estimates are less accurate for languages without word separators. Summaries are requested in English.
- An LLM can omit nuance or misstate a source despite validation. Schema validation guarantees shape, not factual correctness. Readers should check the original source.
- There is no persistence, summary history, distributed cache or cross-instance rate-limit store. Input text is not stored by the app.
- Closing a browser request does not guarantee upstream work is canceled immediately; server deadlines and concurrency limits bound outstanding work.
- This is an interview/demo application with production-oriented safeguards. A live-key acceptance test and deployment-specific firewall configuration remain the operator's responsibility.

## Directory structure

```text
pagebrief/
├── .env.example
├── .github/workflows/ci.yml
├── e2e/pagebrief.spec.ts
├── src/
│   ├── app/
│   │   ├── api/summarize/route.ts
│   │   ├── globals.css
│   │   ├── icon.svg
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── loading-summary.tsx
│   │   ├── pagebrief.tsx
│   │   ├── summary-result.tsx
│   │   ├── theme-provider.tsx
│   │   └── theme-toggle.tsx
│   └── lib/
│       ├── contracts.ts
│       └── server/
│           ├── ai.ts
│           ├── errors.ts
│           ├── handler.ts
│           ├── rate-limit.ts
│           ├── scrape.ts
│           └── url.ts
├── tests/
│   ├── ai.test.ts
│   ├── api.test.ts
│   ├── extraction.test.ts
│   ├── fetch.test.ts
│   ├── rate-limit.test.ts
│   └── url.test.ts
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── package-lock.json
├── playwright.config.ts
├── postcss.config.mjs
├── tsconfig.json
└── vitest.config.ts
```

## Interview walkthrough

“I kept the architecture small: one Next.js application, one POST endpoint and separate modules for URL security, fetching, extraction, AI and response validation. The main security decision is to validate every DNS answer and pin the actual socket to a vetted address, rather than checking DNS and then letting fetch resolve it again. Redirects repeat validation. Extraction and provider requests have strict time and size budgets. I request JSON from Gemini and validate it before returning plain text to React. The UI uses a small explicit state model for idle, loading, success and error. Tests focus on boundaries and failure modes, and the in-memory rate limiter is deliberately documented as a demo safeguard rather than a distributed guarantee.”
