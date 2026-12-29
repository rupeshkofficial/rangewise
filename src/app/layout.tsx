import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Caveat, Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { COINGECKO_URL } from "@/components/Attribution";
import { Logo } from "@/components/Logo";
import Providers from "@/components/Providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Handwritten notes on the landing page
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: ["500", "600"] });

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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${caveat.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Providers>
          <header className="sticky top-0 z-40 bg-bg/95 px-3 pb-2 pt-3 backdrop-blur-md supports-[backdrop-filter]:bg-bg/90">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-2xl border border-line bg-surface-1/80 py-2 pl-4 pr-2 shadow-[0_1px_2px_rgba(12,14,19,0.04),0_8px_24px_-12px_rgba(12,14,19,0.12)] backdrop-blur-md">
              <Link href="/" aria-label="RangeWise home">
                <Logo />
              </Link>
              <nav className="flex items-center gap-0.5 whitespace-nowrap text-sm text-ink-2 sm:gap-1">
                <NavLink href="/board">Range Board</NavLink>
                <NavLink href="/positions" className="hidden sm:block">My positions</NavLink>
                <NavLink href="/methodology" className="hidden md:block">Methodology</NavLink>
                <Link href="/#pools" className="ml-1 rounded-xl bg-ink px-3 py-2 font-medium text-white transition hover:opacity-90 sm:px-3.5">
                  Plan a range
                </Link>
              </nav>
            </div>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="relative mt-16 overflow-hidden border-t border-line bg-surface-1">
            <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-10 pt-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
              <div>
                <Logo />
                <p className="mt-3 max-w-xs text-sm text-ink-2">Know what an LP range earns, what it risks, and when to just hold, before you deposit.</p>
                <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-ink-2">
                  <span className="live-dot" aria-hidden /> Live on Solana mainnet
                </p>
              </div>
              <FooterCol title="Product" links={[["Range Board", "/board"], ["Plan a range", "/#pools"], ["My positions", "/positions"], ["Send feedback", "https://github.com/rupeshkofficial/rangewise/issues/new?template=lp-feedback.yml"]]} />
              <FooterCol
                title="Proof"
                links={[
                  ["Methodology", "/methodology"],
                  ["Real devnet transaction", "https://solscan.io/tx/5Zx8riPdcNge6a7dVLHwUW2daxdeRiCjRhJjm6xKMQ1WVQjzT48zUFSkfSwmsPhBNNkjvy9hpvQnDgXWkFpRQ4YV?cluster=devnet"],
                  ["Source on GitHub", "https://github.com/rupeshkofficial/rangewise"],
                ]}
              />
              <FooterCol title="Data" links={[["CoinGecko", COINGECKO_URL], ["Orca Whirlpools", "https://www.orca.so"], ["Solana", "https://solana.com"]]} />
            </div>
            <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 pb-6 text-xs text-ink-3">
              <span>
                Data provided by{" "}
                <a href={COINGECKO_URL} className="underline" target="_blank" rel="noreferrer">
                  CoinGecko
                </a>
                . Pool state read from Solana. Simulations, not financial advice.
              </span>
              <span>Built on Solana · @rupeshk_kr</span>
            </div>
            <div
              aria-hidden
              className="pointer-events-none select-none bg-gradient-to-b from-ink/[0.07] to-transparent bg-clip-text text-center text-[22vw] font-semibold leading-[0.8] tracking-[-0.06em] text-transparent"
            >
              RangeWise
            </div>
          </footer>
        </Providers>
        {/* Privacy-friendly page-view counts (no cookies); enable "Web Analytics" in the Vercel project */}
        <Analytics />
      </body>
    </html>
  );
}

function NavLink({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={`rounded-lg px-2 py-2 transition hover:bg-surface-2 hover:text-ink sm:px-3 ${className}`}>
      {children}
    </Link>
  );
}

function FooterCol({ title, links }: { title: string; links: Array<[string, string]> }) {
  return (
    <div>
      <p className="eyebrow">{title}</p>
      <ul className="mt-3 space-y-2 text-sm">
        {links.map(([label, href]) => (
          <li key={label}>
            {href.startsWith("http") ? (
              <a href={href} target="_blank" rel="noreferrer" className="text-ink-2 hover:text-ink">
                {label}
              </a>
            ) : (
              <Link href={href} className="text-ink-2 hover:text-ink">
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
