import { Outfit, DM_Serif_Display } from "next/font/google";
import "./globals.css";
import ServiceStatus from "@/components/ServiceStatus";
import ScrollToTop from "@/components/ScrollToTop";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

const dmSerif = DM_Serif_Display({
  variable: "--font-dm-serif",
  subsets: ["latin"],
  weight: "400",
});

export const metadata = {
  title: {
    default: "FairFarm — Farmer Marketplace with Price Transparency",
    template: "%s · FairFarm",
  },
  description:
    "FairFarm connects verified farmers directly with buyers through sealed bidding and transparent mandi prices.",
};

export default function RootLayout({ children }) {
  return (
    // data-scroll-behavior: Next turns smooth scrolling off during page changes
    <html lang="en" data-scroll-behavior="smooth" className={`${outfit.variable} ${dmSerif.variable} h-full antialiased`}>
      {/* browser extensions (e.g. ColorZilla) add attributes to <body>; don't treat that as an app error */}
      <body className="flex min-h-full flex-col font-sans" suppressHydrationWarning>
        <ScrollToTop />
        {children}
        <ServiceStatus />
      </body>
    </html>
  );
}
