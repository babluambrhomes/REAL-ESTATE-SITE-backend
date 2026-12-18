import { Worker } from "bullmq";
import redisConnection from "../config/redis";
import followUpReminderQueue from "../queues/followUpReminder.queue";
import { syncTodayReminders } from "../modules/followUp/followUp.reminder";

const followUpReminderWorker = new Worker(
  "followup-reminders",
  async () => syncTodayReminders(),
  {
    connection: redisConnection,
    concurrency: 1,
  }
);

followUpReminderWorker.on("completed", (job) => {
  console.log(`Follow-up reminder sync job ${job.id} completed`);
});

followUpReminderWorker.on("failed", (job, error) => {
  console.error(`Follow-up reminder sync job ${job?.id} failed:`, error.message);
});

void followUpReminderQueue
  .upsertJobScheduler(
    "daily-followup-reminders",
    { pattern: "0 0 * * *", tz: "Asia/Kolkata" },
    { name: "sync-today", data: {} }
  )
  .catch((error) => {
    console.error("Failed to register daily follow-up reminder sync:", error);
  });

void syncTodayReminders().catch((error) => {
  console.error("Initial follow-up reminder sync failed:", error);
});

export default followUpReminderWorker;
