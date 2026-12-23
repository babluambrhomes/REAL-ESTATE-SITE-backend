import { Queue } from "bullmq";
import redisConnection from "../config/redis";

const monetizationExpiryQueue = new Queue("monetization-expiry", {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: 100,
    removeOnFail: 200,
  },
});

export default monetizationExpiryQueue;
