import { z } from "zod";

export const createPaymentOrderSchema = z.object({
  purpose: z.enum(["SUBSCRIPTION", "ADD_ON"]),
  planId: z.string().uuid().optional(),
  addOnOptionId: z.string().uuid().optional(),
  organizationId: z.string().uuid().optional(),
  targetEntityId: z.string().uuid().optional().nullable(),
  idempotencyKey: z.string().trim().max(120).optional(),
}).superRefine((v, ctx) => {
  if (v.purpose === "SUBSCRIPTION" && !v.planId) ctx.addIssue({ code: "custom", message: "planId is required for SUBSCRIPTION", path: ["planId"] });
  if (v.purpose === "ADD_ON" && !v.addOnOptionId) ctx.addIssue({ code: "custom", message: "addOnOptionId is required for ADD_ON", path: ["addOnOptionId"] });
});

export const confirmManualPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  success: z.boolean().default(true),
  providerPaymentId: z.string().trim().max(120).optional(),
  failureReason: z.string().trim().max(500).optional(),
});

export const listMyPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(["PENDING", "PROCESSING", "SUCCESS", "FAILED", "REFUNDED", "CANCELLED"]).optional(),
  purpose: z.enum(["SUBSCRIPTION", "ADD_ON"]).optional(),
  organizationId: z.string().uuid().optional(),
});
