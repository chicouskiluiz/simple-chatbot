import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Metadata é estampada no HTML estático, então não acompanha o idioma escolhido.
export const metadata: Metadata = {
  title: "Simple Chatbot",
  description: "Local chat connected to Ollama",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      // Precisa acompanhar DEFAULT_LOCALE; `page.tsx` corrige após a hidratação.
      lang="pt"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-full font-sans">{children}</body>
    </html>
  );
}
