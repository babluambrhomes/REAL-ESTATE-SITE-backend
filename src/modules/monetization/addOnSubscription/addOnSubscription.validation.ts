import { z } from "zod";

export const createAddOnSubscriptionSchema = z.object({
  addOnOptionId: z.string().uuid(),
  organizationId: z.string().uuid().optional(),
  targetEntityId: z.string().uuid().optional().nullable(), // property id for boost
  idempotencyKey: z.string().trim().max(120).optional(),
});

export const listMyAddOnSubscriptionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(["ACTIVE", "EXPIRED", "CONSUMED"]).optional(),
  organizationId: z.string().uuid().optional(),
  targetEntityId: z.string().uuid().optional(),
});

export const cancelAddOnSubscriptionSchema = z.object({
  organizationId: z.string().uuid().optional(),
});
