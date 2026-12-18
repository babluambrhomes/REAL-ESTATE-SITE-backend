import { Queue } from "bullmq";
import redisConnection from "../config/redis";

export interface FollowUpReminderJobData {
  dateKey?: string;
}

const followUpReminderQueue = new Queue<FollowUpReminderJobData>(
  "followup-reminders",
  {
    connection: redisConnection,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
      removeOnComplete: 100,
      removeOnFail: 50,
    },
  }
);

export default followUpReminderQueue;
