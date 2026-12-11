import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
export const metadata: Metadata = {
  title: "pagebrief. — Less reading. More understanding.",
  description:
    "Turn any public webpage into a clear, concise summary with key takeaways. Built by Mohammed Shafi.",
  applicationName: "Pagebrief",
  authors: [{ name: "Mohammed Shafi", url: "https://shafidesigns.in/" }],
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
