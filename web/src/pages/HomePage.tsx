import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "../styles/landing.css";
import { Icon } from "../components/landing/icons";
import {
  useLandingTheme,
  useReveal,
  useRotatingWord,
} from "../components/landing/hooks";
import { ScriptedChat } from "../components/landing/ScriptedChat";
import { AgentShowcase } from "../components/landing/AgentShowcase";
import {
  CHANNELS,
  FAQS,
  FEATURES,
  HERO_SCRIPT,
  STEPS,
} from "../components/landing/landingData";

const ROTATING_WORDS = ["reception", "sales", "bookings", "FAQs", "follow-ups"];

export function HomePage() {
  const [theme, toggleTheme] = useLandingTheme();
  const wordIndex = useRotatingWord(ROTATING_WORDS);
  const [stuck, setStuck] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  // Toggle the nav's "stuck" border without a scroll listener.
  useEffect(() => {
    const node = sentinel.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setStuck(!entry.isIntersecting),
      { rootMargin: "-68px 0px 0px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="lp" data-theme={theme}>
      <div ref={sentinel} aria-hidden="true" />

      <nav className={`lp-nav${stuck ? " is-stuck" : ""}`} aria-label="Main">
        <div className="lp-container lp-nav__inner">
          <Link to="/" className="lp-brand">
            <span className="lp-brand__mark" aria-hidden="true">
              <Icon name="bot" size={18} strokeWidth={2.25} />
            </span>
            Terk
          </Link>

          <div className="lp-nav__links">
            <a href="#agents" className="lp-nav__link">
              Agents
            </a>
            <a href="#how" className="lp-nav__link">
              How it works
            </a>
            <a href="#faq" className="lp-nav__link">
              FAQ
            </a>
          </div>

          <div className="lp-nav__actions">
            <button
              type="button"
              className="lp-theme"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
            </button>
            <Link to="/login" className="lp-nav__signin">
              Sign in
            </Link>
            <Link to="/register" className="lp-btn lp-btn--primary">
              Get started
            </Link>
          </div>
        </div>
      </nav>

      <main>
        {/* Hero */}
        <header className="lp-hero">
          <div className="lp-hero__grid" aria-hidden="true" />
          <div className="lp-hero__horizon" aria-hidden="true" />

          <div className="lp-container lp-hero__inner">
            <a href="#agents" className="lp-hero__eyebrow lp-anim lp-anim--1">
              AI employees for your front office
              <Icon
                name="arrowRight"
                size={15}
                className="lp-hero__eyebrow-arrow"
                aria-hidden="true"
              />
            </a>

            <h1 className="lp-hero__title lp-anim lp-anim--2">
              AI employees that
              <br />
              handle your{" "}
              <span className="lp-rotator">
                <span className="lp-rotator__word" key={wordIndex}>
                  {ROTATING_WORDS[wordIndex]}
                </span>
              </span>
              .
            </h1>

            <p className="lp-hero__sub lp-anim lp-anim--3">
              TERK Receptionist, TERK Sales, and TERK Marketing answer WhatsApp, Instagram, and web
              chat from one shared company brain.
            </p>

            <div className="lp-hero__cta lp-anim lp-anim--4">
              <Link to="/register" className="lp-btn lp-btn--primary lp-btn--lg">
                Get started
                <Icon name="arrowRight" size={18} className="lp-btn__arrow" />
              </Link>
              <a href="#agents" className="lp-btn lp-btn--ghost lp-btn--lg">
                See a live demo
              </a>
            </div>

            <div className="lp-hero__preview lp-anim lp-anim--up lp-anim--5">
              <div className="lp-hero__previewInner">
                <ScriptedChat script={HERO_SCRIPT} title="Terk front office" />
              </div>
              <p className="lp-preview__label">
                Illustrated preview. A simulated conversation, not a live agent.
              </p>
            </div>
          </div>
        </header>

        {/* Channels */}
        <section className="lp-container lp-reveal" ref={useReveal<HTMLElement>()}>
          <div className="lp-channels">
            <p className="lp-channels__caption">One brain across every channel</p>
            {CHANNELS.map((channel) => (
              <span className="lp-channels__item" key={channel.label}>
                <Icon name={channel.icon} size={17} strokeWidth={2} />
                {channel.label}
              </span>
            ))}
          </div>
        </section>

        {/* Agent showcase */}
        <section id="agents" className="lp-container lp-section">
          <div className="lp-section__head lp-reveal" ref={useReveal()}>
            <h2>One front office, three specialists</h2>
            <p className="lp-section__lead">
              Pick an agent to see how it answers, what it handles, and when it hands a
              conversation to your team.
            </p>
          </div>
          <div className="lp-reveal" ref={useReveal()}>
            <AgentShowcase />
          </div>
        </section>

        {/* Features bento */}
        <section className="lp-container lp-section">
          <div className="lp-section__head lp-reveal" ref={useReveal()}>
            <h2>Everything shares one company brain</h2>
            <p className="lp-section__lead">
              Upload your documents, catalog, and policies once. Every agent reads from
              the same source of truth.
            </p>
          </div>

          <div className="lp-bento lp-reveal" ref={useReveal()}>
            <article className="lp-feature lp-feature--brain">
              <div>
                <span className="lp-feature__icon">
                  <Icon name={FEATURES[0].icon} size={22} />
                </span>
                <h3>{FEATURES[0].title}</h3>
                <p className="lp-feature__body">{FEATURES[0].body}</p>
              </div>
              <span className="lp-feature__spark">
                <Icon name="sparkles" size={15} />
                No one ever repeats themselves
              </span>
            </article>

            {FEATURES.slice(1).map((feature) => (
              <article className="lp-feature" key={feature.title}>
                <span className="lp-feature__icon">
                  <Icon name={feature.icon} size={22} />
                </span>
                <h3>{feature.title}</h3>
                <p className="lp-feature__body">{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="lp-container lp-section">
          <div className="lp-section__head lp-section__head--center lp-reveal" ref={useReveal()}>
            <h2>From upload to your first handled conversation</h2>
            <p className="lp-section__lead">
              Start with your own knowledge and the channels you already use. No new
              numbers, no rebuild.
            </p>
          </div>

          <div className="lp-steps lp-reveal" ref={useReveal()}>
            {STEPS.map((step, index) => (
              <article className="lp-step" key={step.title}>
                <div className="lp-step__top">
                  <span className="lp-step__num">0{index + 1}</span>
                  <span className="lp-step__icon">
                    <Icon name={step.icon} size={20} />
                  </span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="lp-container lp-section">
          <div className="lp-section__head lp-section__head--center lp-reveal" ref={useReveal()}>
            <h2>A few things worth knowing</h2>
          </div>

          <div className="lp-faq lp-reveal" ref={useReveal()}>
            {FAQS.map((faq) => (
              <details className="lp-faq__item" key={faq.question}>
                <summary className="lp-faq__q">
                  {faq.question}
                  <Icon name="chevronDown" size={20} />
                </summary>
                <p className="lp-faq__a">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA band */}
        <section className="lp-container lp-section">
          <div className="lp-cta lp-reveal" ref={useReveal()}>
            <h2>Put your front office on autopilot</h2>
            <p>
              Set up TERK Receptionist, TERK Sales, and TERK Marketing in minutes, and keep full
              control over what goes out.
            </p>
            <Link to="/register" className="lp-btn lp-btn--primary lp-btn--lg">
              Get started
              <Icon name="arrowRight" size={18} className="lp-btn__arrow" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer__inner">
          <Link to="/" className="lp-brand">
            <span className="lp-brand__mark" aria-hidden="true">
              <Icon name="bot" size={18} strokeWidth={2.25} />
            </span>
            Terk
          </Link>
          <p className="lp-footer__note">Sign in to try the assistant on your own workspace.</p>
          <div className="lp-footer__links">
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/data-deletion">Data deletion</Link>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Get started</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
