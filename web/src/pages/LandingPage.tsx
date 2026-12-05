import '../styles/landing.css';

export default function LandingPage() {
  return (
    <div className="mp-root min-h-screen bg-ground font-sans text-ink antialiased overflow-x-clip">
      <header />
      <main>
        <section id="top" className="mp-hero-glow px-6 pt-[72px] pb-24">
          <div className="max-w-[1200px] mx-auto">
            <h1 className="text-[clamp(44px,6vw,82px)] leading-none font-medium tracking-[-0.045em]">
              From what was said to what{' '}
              <em className="font-serif italic font-normal tracking-[-0.02em] text-violet">
                gets done.
              </em>
            </h1>
            <p className="mt-4 font-mono text-xs text-muted">
              Foundations ready · Launch sync · L14
            </p>
          </div>
        </section>
        <section id="problem" />
        <section id="how" className="scroll-mt-24" />
        <section id="features" className="scroll-mt-24" />
        <section id="impact" className="scroll-mt-24" />
        <section id="trust" className="scroll-mt-24" />
        <section id="start" />
      </main>
      <footer />
    </div>
  );
}
