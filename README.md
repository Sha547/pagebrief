# pagebrief.

Paste a webpage URL to get a short summary and 3–5 key takeaways. Built with Next.js, React, Tailwind CSS and OpenRouter or Gemini.

## Run locally

You’ll need Node.js 22.12+ and an [OpenRouter key](https://openrouter.ai/settings/keys) or a [Gemini key](https://aistudio.google.com/api-keys).

```bash
npm install
cp .env.example .env.local
```

In `.env.local` at the project root, set `OPENROUTER_API_KEY` to your key. The default model, `nvidia/nemotron-3.5-super-vl:free`, is a free model. For Gemini instead, leave the OpenRouter key empty and set `GEMINI_API_KEY`. Then run:

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000). This command runs both the frontend and backend. Change `OPENROUTER_MODEL` or `GEMINI_MODEL` if needed. OpenRouter takes priority when both keys are set. Keep API keys on the server.

## How it works

`POST /api/summarize` takes a URL, fetches the page, extracts its text with Cheerio and sends it to the configured AI provider. The response includes a summary, takeaways and a link to the source. Nothing is saved.

It works with public HTML pages. It won’t read PDFs, pages that need JavaScript, or content behind a login or paywall. Long pages are cut to the first 40,000 characters. Summaries can miss details, so check the original when it matters. Page text is sent to OpenRouter and its model provider, or to Google when using Gemini.

The server blocks private network addresses and limits request size, duration and frequency. Rate limits are kept in memory and aren’t shared across server instances.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Tests use mocked AI responses; they don’t need an API key. To deploy, import the repo into Vercel and add `OPENROUTER_API_KEY` (or `GEMINI_API_KEY`) to the Production environment and redeploy.

Made by [Mohammed Shafi](https://shafidesigns.in/).
