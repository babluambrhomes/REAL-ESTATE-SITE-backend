import { z } from "zod";

export const subscribePlanSchema = z.object({
  planId: z.string().uuid(),
  organizationId: z.string().uuid().optional(), // explicit org context
  autoRenew: z.boolean().optional().default(true),
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const listMySubscriptionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(["ACTIVE", "PAST_DUE", "CANCELED", "EXPIRED"]).optional(),
  organizationId: z.string().uuid().optional(),
});

export const cancelSubscriptionSchema = z.object({
  cancelAtPeriodEnd: z.boolean().optional().default(true),
  organizationId: z.string().uuid().optional(),
});
