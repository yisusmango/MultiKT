import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MultiKT — Watch Kick & Twitch Together",
  description:
    "Watch multiple Kick and Twitch livestreams side-by-side in a sleek dark multistream viewer with integrated live chat and shareable URLs.",
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} min-h-screen bg-[#09090b] font-sans text-zinc-100 antialiased selection:bg-[#9146FF]/30 selection:text-white`}
      >
        {children}
      </body>
    </html>
  );
}
