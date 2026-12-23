import { z } from "zod";

const baseAddOn = {
  code: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(5000).optional().nullable(),
  category: z.enum(["LISTING", "LEADS", "TEAM", "BOOST"]),
  applicableTo: z.enum(["INDIVIDUAL", "ORGANIZATION", "ALL"]).optional().default("ALL"),
  billingCycle: z.enum(["MONTHLY", "YEARLY", "ONE_TIME"]).optional().default("ONE_TIME"),
  config: z.record(z.string(), z.any()).optional().default({}),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().optional().default(0),
};

export const createAddOnSchema = z.object(baseAddOn);
export const updateAddOnSchema = z.object(baseAddOn).partial();

export const createAddOnOptionSchema = z.object({
  label: z.string().trim().max(120).optional().nullable(),
  price: z.coerce.number().min(0),
  currency: z.string().trim().length(3).default("INR"),
  quantity: z.coerce.number().int().min(1).optional().nullable(),
  durationDays: z.coerce.number().int().min(1).optional().nullable(),
  config: z.record(z.string(), z.any()).optional().default({}),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().optional().default(0),
});
export const updateAddOnOptionSchema = createAddOnOptionSchema.partial();

export const listAddOnsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  category: z.enum(["LISTING", "LEADS", "TEAM", "BOOST"]).optional(),
  applicableTo: z.enum(["INDIVIDUAL", "ORGANIZATION", "ALL"]).optional(),
  isActive: z.enum(["true", "false"]).optional(),
  q: z.string().trim().max(100).optional(),
});
