import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";

export const TERK_CONTACT_EMAIL = "UI.Jayson@gmail.com";
export const TERK_SITE_URL = "https://terky.netlify.app";

export function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} — TERK`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <main className="legal">
      <p className="legal__brand">
        <Link to="/">TERK</Link>
      </p>
      <h1>{title}</h1>
      {children}
      <nav className="legal__nav" aria-label="Legal">
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/terms">Terms of Service</Link>
        <Link to="/data-deletion">Data deletion</Link>
      </nav>
      <p className="legal__contact">
        <a href={`mailto:${TERK_CONTACT_EMAIL}`}>{TERK_CONTACT_EMAIL}</a>
      </p>
    </main>
  );
}
