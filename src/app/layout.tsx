import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { COINGECKO_URL } from "@/components/Attribution";
import Providers from "@/components/Providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const SITE = "https://rangewise-ebon.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "RangeWise: plan your Orca LP range with real data",
  description:
    "Replay 30 days of real CoinGecko pool data against Solana on-chain liquidity to see what an Orca Whirlpool range would have earned, lost, and risked, before you deposit.",
  openGraph: { siteName: "RangeWise", type: "website", url: SITE },
  twitter: { card: "summary_large_image", creator: "@rupeshk_kr" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Providers>
          <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/70 backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
              <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
                <Logo />
                RangeWise
              </Link>
              <nav className="flex items-center gap-5 text-sm text-ink-2">
                <Link href="/#how" className="hidden hover:text-ink sm:inline">How it works</Link>
                <Link href="/methodology" className="hover:text-ink">Methodology</Link>
                <Link href="/#pools" className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-ink transition hover:border-accent/60">
                  Plan a range
                </Link>
              </nav>
            </div>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="mt-10 border-t border-line">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-ink-3">
              <span>
                Data provided by{" "}
                <a href={COINGECKO_URL} className="text-ink-2 underline" target="_blank" rel="noreferrer">
                  CoinGecko
                </a>
                . Pool state read from Solana mainnet. Simulations, not financial advice.
              </span>
              <a href="https://github.com/rupeshkofficial/rangewise" className="hover:text-ink-2" target="_blank" rel="noreferrer">
                Source on GitHub
              </a>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <rect x="2" y="7" width="20" height="10" rx="3" fill="#338ced" opacity="0.18" />
      <path d="M2 15 L7 11 L11 13 L16 8 L22 10" fill="none" stroke="#338ced" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
