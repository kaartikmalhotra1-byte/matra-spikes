import { Footer } from "@/components/landing/Footer";
import { LandingFonts } from "@/components/landing/Fonts";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Nav } from "@/components/landing/Nav";
import { TestModeBanner } from "@/components/landing/TestModeBanner";
import styles from "@/components/landing/tokens.module.css";

export default function LandingPage() {
  return (
    <div className={styles.root}>
      <LandingFonts />
      <TestModeBanner />
      <Nav />
      <main>
        <Hero />
        <HowItWorks />
      </main>
      <Footer />
    </div>
  );
}
