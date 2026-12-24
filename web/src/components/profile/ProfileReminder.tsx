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
    <section className="cb-pane flex flex-wrap items-center justify-between gap-3 p-4 sm:px-[22px] sm:py-5" role="status">
      <p className="m-0 text-[13.5px]">{reminder.message}</p>
      <div className="flex flex-wrap gap-2">
        <Link to={reminder.href} className="cb-btn cb-btn-ink">
          Add it
        </Link>
        <button type="button" className="cb-btn" onClick={() => void dismiss()}>
          Dismiss
        </button>
      </div>
    </section>
  );
}
