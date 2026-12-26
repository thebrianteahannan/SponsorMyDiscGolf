import type { Metadata } from "next";
import { Suspense } from "react";
import { Oswald, Outfit, Rajdhani } from "next/font/google";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import EmailConfirmationRedirect from "@/components/EmailConfirmationRedirect";
import "./globals.css";

const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const rajdhani = Rajdhani({
  variable: "--font-rajdhani",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Sponsor My Disc Golf",
  description:
    "Disc golfers publish sponsor-ready profiles. Sponsors browse talent, review results, and get in touch.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${oswald.variable} ${outfit.variable} ${rajdhani.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Suspense fallback={<div className="h-[61px] border-b border-line bg-desk" />}>
          <Header />
        </Suspense>
        <EmailConfirmationRedirect />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
