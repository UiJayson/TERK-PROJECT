import { Link } from "react-router-dom";
import { LegalLayout, TERK_CONTACT_EMAIL } from "./LegalLayout";

export function DataDeletionPage() {
  return (
    <LegalLayout title="Data deletion">
      <p>
        To ask TERK to delete personal data, email{" "}
        <a href={`mailto:${TERK_CONTACT_EMAIL}`}>{TERK_CONTACT_EMAIL}</a>.
      </p>
      <p>In the email, include:</p>
      <ul>
        <li>the WhatsApp phone number, if you messaged a business that uses TERK</li>
        <li>or the email address on the TERK workspace, if you are the business</li>
      </ul>
      <p>
        Say that you want the data deleted. We delete the phone number, profile name,
        and message content we store for that number, or the workspace data you name.
        We email you when it is done.
      </p>
      <p>
        We do not sell this data. What we collect and why is in the{" "}
        <Link to="/privacy">Privacy Policy</Link>.
      </p>
    </LegalLayout>
  );
}
