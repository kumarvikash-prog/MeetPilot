import '../styles/landing.css';
import { Hero } from '../features/landing/sections/Hero';
import { NavBar } from '../features/landing/sections/NavBar';

export default function LandingPage() {
  return (
    <div className="mp-root min-h-screen bg-ground font-sans text-ink antialiased overflow-x-clip">
      <NavBar />
      <main>
        <Hero />
        <section id="problem" className="min-h-[300px]" />
        <section id="how" className="scroll-mt-24 min-h-[300px]" />
        <section id="features" className="scroll-mt-24 min-h-[300px]" />
        <section id="impact" className="scroll-mt-24 min-h-[300px]" />
        <section id="trust" className="scroll-mt-24 min-h-[300px]" />
        <section id="start" className="min-h-[200px]" />
      </main>
      <footer />
    </div>
  );
}
