import { Link } from "react-router-dom";
import { LegalLayout, TERK_CONTACT_EMAIL, TERK_SITE_URL } from "./LegalLayout";

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy">
      <p className="legal__meta">Last updated 20 October 2026</p>
      <p>
        TERK is based in Nigeria. This policy covers the TERK website at{" "}
        <a href={TERK_SITE_URL}>{TERK_SITE_URL}</a>. To ask a question or request
        deletion, email <a href={`mailto:${TERK_CONTACT_EMAIL}`}>{TERK_CONTACT_EMAIL}</a>.
      </p>

      <h2>Who this covers</h2>
      <p>
        It covers two groups. People who send a WhatsApp message to a business that
        uses TERK. And the businesses that keep a workspace on TERK.
      </p>

      <h2>WhatsApp messages</h2>
      <p>When you message a business on WhatsApp through TERK, we receive and store:</p>
      <ul>
        <li>your phone number</li>
        <li>your WhatsApp profile name</li>
        <li>the content of your messages</li>
      </ul>
      <p>
        We use that information to reply. A third-party AI provider drafts the reply.
        We send the message content to that provider for this purpose. We store the
        phone number, profile name, and message content in our database so the
        business and the assistant can continue the conversation.
      </p>
      <p>We do not sell this data. We do not use it for advertising.</p>

      <h2>Businesses that use TERK</h2>
      <p>
        If you open a workspace, we store the account details you give us, the facts
        and documents you add, and your customers’ conversations. Those conversations
        include your customers’ WhatsApp phone numbers, profile names, and message
        content. We store this in our database and use it to run the assistant for
        your business. We do not sell it.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep a WhatsApp phone number, profile name, and message content while the
        business keeps that conversation in TERK. We delete it when you or the
        business ask us to. If a workspace is closed, email us and we will delete the
        data you name. We do not keep a copy to sell.
      </p>

      <h2>Deletion</h2>
      <p>
        Email <a href={`mailto:${TERK_CONTACT_EMAIL}`}>{TERK_CONTACT_EMAIL}</a> and
        ask us to delete your data. Include the WhatsApp phone number, or the email
        address on the TERK workspace. We delete what we store for that person or
        workspace and reply to confirm. Step-by-step instructions are on the{" "}
        <Link to="/data-deletion">data deletion</Link> page.
      </p>

      <h2>Contact</h2>
      <p>
        TERK
        <br />
        Nigeria
        <br />
        <a href={TERK_SITE_URL}>{TERK_SITE_URL}</a>
        <br />
        <a href={`mailto:${TERK_CONTACT_EMAIL}`}>{TERK_CONTACT_EMAIL}</a>
      </p>
    </LegalLayout>
  );
}
