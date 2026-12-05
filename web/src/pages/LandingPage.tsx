import '../styles/landing.css';
import '../styles/motion.css';
import { MotionRoot } from '../features/landing/motion/MotionRoot';
import { FeaturesBento } from '../features/landing/sections/FeaturesBento';
import { FinalCta } from '../features/landing/sections/FinalCta';
import { Footer } from '../features/landing/sections/Footer';
import { Hero } from '../features/landing/sections/Hero';
import { HowItWorks } from '../features/landing/sections/HowItWorks';
import { Impact } from '../features/landing/sections/Impact';
import { NavBar } from '../features/landing/sections/NavBar';
import { Problem } from '../features/landing/sections/Problem';
import { Trust } from '../features/landing/sections/Trust';

export default function LandingPage() {
  return (
    <MotionRoot>
      <NavBar />
      <main>
        <Hero />
        <Problem />
        <HowItWorks />
        <FeaturesBento />
        <Impact />
        <Trust />
        <FinalCta />
      </main>
      <Footer />
    </MotionRoot>
  );
}
