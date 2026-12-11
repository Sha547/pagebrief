import { z } from "zod";

export const summarySchema = z
  .object({
    summary: z.string().trim().min(40).max(2200),
    takeaways: z.array(z.string().trim().min(10).max(500)).min(3).max(5),
  })
  .strict();
export const resultSchema = summarySchema.extend({
  title: z.string().min(1).max(300),
  url: z.url(),
  domain: z.string().min(1),
  wordCount: z.number().int().positive(),
  readingMinutes: z.number().int().positive(),
  truncated: z.boolean(),
});
export type Summary = z.infer<typeof summarySchema>;
export type SummaryResult = z.infer<typeof resultSchema>;
