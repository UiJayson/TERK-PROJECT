import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { dismissProfileReminder, fetchProfile } from "../../api/onboarding";
import type { ProfileReminder as Reminder } from "../../../netlify/functions/_shared/onboarding/profile-interview.ts";

export function ProfileReminderBanner() {
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchProfile()
      .then((view) => {
        if (active) setReminder(view.reminder);
      })
      .catch(() => {
        if (active) setReminder(null);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!reminder || hidden) return null;

  async function dismiss() {
    const topic = reminder?.topic;
    setHidden(true);
    if (!topic) return;
    try {
      await dismissProfileReminder(topic);
    } catch {
      // The banner is already hidden in this browser. The server copy returns on the next visit.
    }
  }

  return (
    <section className="profile-banner" role="status">
      <p>{reminder.message}</p>
      <div className="profile-banner__actions">
        <Link to={reminder.href} className="btn-pill">
          Add it
        </Link>
        <button type="button" className="btn-pill btn-pill--outline" onClick={() => void dismiss()}>
          Dismiss
        </button>
      </div>
    </section>
  );
}
