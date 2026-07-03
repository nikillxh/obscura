import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import Script from "next/script";
import Navbar from "@/components/Navbar";
import "./globals.css";

const disp = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-disp",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://zkleverage.vercel.app"),
  title: "Obscura / ZK Leverage",
  description: "Confidential perpetuals on Stellar. Prove solvency, hide your position.",
  openGraph: {
    title: "Obscura / ZK Leverage",
    description: "Confidential perpetuals on Stellar. Prove solvency, hide your position.",
    url: "https://zkleverage.vercel.app",
    siteName: "ZKLeverage",
    images: ["/logo.png"],
  },
  icons: { icon: "/icon.png" },
};

// App shell: loads fonts + snarkjs (before hydration so the prover is ready), then renders the navbar and page.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${disp.variable} ${mono.variable}`}>
        <Script
          src="https://cdn.jsdelivr.net/npm/snarkjs@0.7.5/build/snarkjs.min.js"
          strategy="beforeInteractive"
        />
        <div className="grain" />
        <Navbar />
        {children}
      </body>
    </html>
  );
}
