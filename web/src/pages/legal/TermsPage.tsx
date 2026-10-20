import { Link } from "react-router-dom";
import { LegalLayout, TERK_CONTACT_EMAIL, TERK_SITE_URL } from "./LegalLayout";

export function TermsPage() {
  return (
    <LegalLayout title="Terms of Service">
      <p className="legal__meta">Last updated 20 October 2026</p>
      <p>
        These terms cover use of TERK at <a href={TERK_SITE_URL}>{TERK_SITE_URL}</a>.
        TERK is based in Nigeria. Questions:{" "}
        <a href={`mailto:${TERK_CONTACT_EMAIL}`}>{TERK_CONTACT_EMAIL}</a>.
      </p>

      <h2>The service</h2>
      <p>
        TERK lets a business reply to customer messages, including WhatsApp, with an
        assistant. A third-party AI provider drafts replies from the message and from
        the facts the business has stored.
      </p>

      <h2>The business using TERK</h2>
      <p>If you run a workspace, you are responsible for:</p>
      <ul>
        <li>the facts you give the assistant</li>
        <li>the messages sent to your customers</li>
        <li>having a proper reason to handle your customers’ WhatsApp messages</li>
      </ul>
      <p>
        People who message your WhatsApp number are your customers. TERK provides the
        software.
      </p>

      <h2>AI replies</h2>
      <p>
        A reply can be wrong or incomplete. Check anything important before you rely
        on it. TERK does not promise that an automated reply is accurate.
      </p>

      <h2>Data</h2>
      <p>
        We store messages and account data as described in the{" "}
        <Link to="/privacy">Privacy Policy</Link>. We do not sell personal data.
        Deletion requests go to{" "}
        <a href={`mailto:${TERK_CONTACT_EMAIL}`}>{TERK_CONTACT_EMAIL}</a>, as set out
        on the <Link to="/data-deletion">data deletion</Link> page.
      </p>

      <h2>Acceptable use</h2>
      <p>
        Do not use TERK to send unlawful messages, to harass anyone, or to message
        someone who should not be contacted. We may stop a workspace that is used
        this way.
      </p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of the Federal Republic of Nigeria.</p>
    </LegalLayout>
  );
}
