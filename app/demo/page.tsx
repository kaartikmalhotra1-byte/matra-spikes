import type { Metadata } from "next";
import { AddScreens } from "@/components/demo/AddScreens";
import { DemoNav } from "@/components/demo/DemoNav";
import { LandingFonts } from "@/components/landing/Fonts";
import { TestModeBanner } from "@/components/landing/TestModeBanner";
import styles from "@/components/landing/tokens.module.css";

export const metadata: Metadata = {
  title: "Add your product screens — Matra",
};

export default function DemoPage() {
  return (
    <div className={`${styles.root} flex min-h-screen flex-col`}>
      <LandingFonts />
      <TestModeBanner />
      <DemoNav />
      <AddScreens />
    </div>
  );
}
