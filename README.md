# pagebrief.

Paste a webpage URL to get a short summary and 3–5 key takeaways. Built with Next.js, React, Tailwind CSS and Gemini.

## Run locally

You’ll need Node.js 22.12+ and a [Gemini API key](https://aistudio.google.com/api-keys).

```bash
npm install
cp .env.example .env.local
```

Add your key to `GEMINI_API_KEY` in `.env.local`, then run:

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000). You can change `GEMINI_MODEL` in `.env.local` if needed. Keep your API key on the server.

## How it works

`POST /api/summarize` takes a URL, fetches the page, extracts its text with Cheerio and sends it to Gemini. The response includes a summary, takeaways and a link to the source. Nothing is saved.

It works with public HTML pages. It won’t read PDFs, pages that need JavaScript, or content behind a login or paywall. Long pages are cut to the first 40,000 characters. Summaries can miss details, so check the original when it matters. Page text is sent to Google for summarization.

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

Tests use mocked Gemini responses; they don’t need an API key. To deploy, import the repo into Vercel and set the variables from `.env.example`.

Made by [Mohammed Shafi](https://shafidesigns.in/).
