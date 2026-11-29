import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SplashScreen from "@/components/SplashScreen";
import Hero from "@/components/landing/Hero";
import MarketActivity from "@/components/landing/MarketActivity";
import HowItWorks from "@/components/landing/HowItWorks";
import PriceTransparency from "@/components/landing/PriceTransparency";

export default function Home() {
  return (
    <>
      <SplashScreen />
      <Navbar />
      <main className="flex-1">
        <Hero />
        <MarketActivity />
        <HowItWorks />
        <PriceTransparency />
      </main>
      <Footer />
    </>
  );
}
