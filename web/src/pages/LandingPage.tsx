import '../styles/landing.css';
import { Hero } from '../features/landing/sections/Hero';
import { HowItWorks } from '../features/landing/sections/HowItWorks';
import { NavBar } from '../features/landing/sections/NavBar';
import { Problem } from '../features/landing/sections/Problem';

export default function LandingPage() {
  return (
    <div className="mp-root min-h-screen bg-ground font-sans text-ink antialiased overflow-x-clip">
      <NavBar />
      <main>
        <Hero />
        <Problem />
        <HowItWorks />
        <section id="features" className="scroll-mt-24 min-h-[300px]" />
        <section id="impact" className="scroll-mt-24 min-h-[300px]" />
        <section id="trust" className="scroll-mt-24 min-h-[300px]" />
        <section id="start" className="min-h-[200px]" />
      </main>
      <footer />
    </div>
  );
}
