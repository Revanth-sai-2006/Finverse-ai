"use client";
import { Clarity } from "@/components/landing/Clarity";
import { FinalCTA, LandingFooter } from "@/components/landing/Footer";
import { Forecast } from "@/components/landing/Forecast";
import { Health } from "@/components/landing/Health";
import { Hero } from "@/components/landing/Hero";
import { Insights } from "@/components/landing/Insights";
import { ScrollGlow } from "@/components/landing/Motion";
import { LandingNav } from "@/components/landing/Nav";
import { Perspectives } from "@/components/landing/Perspectives";
import { Trust } from "@/components/landing/Trust";
import { useDemo } from "@/components/landing/useDemo";

export default function Landing() {
  const { start, busy } = useDemo();
  return (
    <div className="lv-root relative min-h-screen overflow-x-clip">
      <ScrollGlow />
      <LandingNav />
      <main id="main">
        <Hero onDemo={() => start()} busy={busy === "any"} />
        <Clarity />
        <Forecast />
        <Health />
        <Insights />
        <Perspectives onDemo={(a) => start(a)} busy={busy} />
        <Trust />
        <FinalCTA onDemo={() => start()} busy={busy === "any"} />
      </main>
      <LandingFooter />
    </div>
  );
}
