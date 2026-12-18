import cron from "node-cron";
import { storage } from "./storage/index";
import { sendEventReminderEmail } from "./email";

/** Send the daily reminder emails; shared by local cron and Vercel Cron. */
export async function runEventReminderJob(): Promise<number> {
  console.log("[cron] Running daily event reminder job");
  const attendees = await storage.getConfirmedRsvpsWithEmailsForTomorrow();
  console.log(`[cron] Sending reminders to ${attendees.length} attendee(s)`);
  let sent = 0;
  for (const a of attendees) {
    if (!a.userEmail) continue;
    await sendEventReminderEmail(
      a.userEmail,
      a.firstName ?? "there",
      a.eventTitle,
      a.startsAt,
      a.location,
      a.clubName,
      a.eventId,
    );
    sent++;
  }
  console.log(`[cron] Event reminder job complete; sent ${sent}`);
  return sent;
}

export function startCronJobs(): void {
  // Daily event reminder — 09:00 IST (03:30 UTC).
  cron.schedule("30 3 * * *", async () => {
    try {
      await runEventReminderJob();
    } catch (err) {
      console.error("[cron] Event reminder job failed:", err);
    }
  }, { timezone: "UTC" });

  console.log("[cron] Scheduled daily event reminders at 09:00 IST");
}
