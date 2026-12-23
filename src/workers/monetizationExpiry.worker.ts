import { Worker } from "bullmq";
import redisConnection from "../config/redis";
import monetizationExpiryQueue from "../queues/monetizationExpiry.queue";
import { syncMonetizationExpiry } from "../modules/monetization/monetization.expiry";

const monetizationExpiryWorker = new Worker(
  "monetization-expiry",
  async () => syncMonetizationExpiry(),
  { connection: redisConnection, concurrency: 1 }
);

monetizationExpiryWorker.on("completed", (job) => {
  console.log(`Monetization expiry job ${job.id} completed`);
});

monetizationExpiryWorker.on("failed", (job, error) => {
  console.error(`Monetization expiry job ${job?.id} failed:`, error.message);
});

void monetizationExpiryQueue
  .upsertJobScheduler(
    "daily-monetization-expiry",
    { pattern: "15 0 * * *", tz: "Asia/Kolkata" },
    { name: "sync-expiry", data: {} }
  )
  .catch((error) => {
    console.error("Failed to register monetization expiry scheduler:", error);
  });

void syncMonetizationExpiry().catch((error) => {
  console.error("Initial monetization expiry sync failed:", error);
});

export default monetizationExpiryWorker;
