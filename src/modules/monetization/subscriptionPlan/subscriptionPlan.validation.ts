import { z } from "zod";

export const createSubscriptionPlanSchema = z.object({
  code: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(5000).optional().nullable(),
  target: z.enum(["INDIVIDUAL", "ORGANIZATION", "ALL"]),
  billingCycle: z.enum(["MONTHLY", "YEARLY", "ONE_TIME"]),
  price: z.coerce.number().min(0),
  currency: z.string().trim().length(3).default("INR"),
  limits: z.record(z.string(), z.any()).optional().default({}),
  features: z.array(z.string().trim().min(1)).optional().default([]),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().optional().default(0),
});

export const updateSubscriptionPlanSchema = createSubscriptionPlanSchema.partial();

export const listSubscriptionPlansQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  target: z.enum(["INDIVIDUAL", "ORGANIZATION", "ALL"]).optional(),
  billingCycle: z.enum(["MONTHLY", "YEARLY", "ONE_TIME"]).optional(),
  isActive: z.enum(["true", "false"]).optional(),
  q: z.string().trim().max(100).optional(),
});

export type CreateSubscriptionPlanInput = z.infer<typeof createSubscriptionPlanSchema>;
export type UpdateSubscriptionPlanInput = z.infer<typeof updateSubscriptionPlanSchema>;
export type ListSubscriptionPlansQueryInput = z.infer<typeof listSubscriptionPlansQuerySchema>;
