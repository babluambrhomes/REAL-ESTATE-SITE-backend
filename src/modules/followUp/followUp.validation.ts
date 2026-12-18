import { z } from "zod";

export const followUpTypes = [
  "CALL",
  "WHATSAPP",
  "EMAIL",
  "SITE_VISIT",
  "MEETING",
  "OTHER",
] as const;

export const followUpStatuses = ["PENDING", "DONE", "MISSED", "CANCELLED"] as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/;

const isoDateString = z
  .string()
  .trim()
  .regex(ISO_DATE, "Invalid date (expected YYYY-MM-DD)")
  .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00.000Z`).getTime()), "Invalid date");

const isoDateTimeString = z
  .string()
  .trim()
  .regex(ISO_DATETIME, "Invalid date-time (expected ISO format)")
  .refine((v) => !Number.isNaN(new Date(v.replace(" ", "T")).getTime()), "Invalid date-time");

const toDate = (v: string): Date => new Date(`${v}T00:00:00.000Z`);

const toDateTime = (v: string): Date => new Date(v.replace(" ", "T"));

const asTime = (v: string): number => new Date(v.replace(" ", "T")).getTime();

const reminderBeforeFollowUp = (data: { reminderTime: string; followUpTime: string }) =>
  asTime(data.reminderTime) <= asTime(data.followUpTime);

export const createFollowUpSchema = z
  .object({
    leadInquiryId: z.string().uuid("Invalid lead inquiry id"),
    type: z.enum(followUpTypes).optional(),
    followUpDate: isoDateString.optional(),
    followUpTime: isoDateTimeString,
    reminderTime: isoDateTimeString,
    message: z.string().max(2000, "Message must be at most 2000 characters").trim().optional(),
  })
  .refine(reminderBeforeFollowUp, {
    message: "reminderTime must be before or equal to followUpTime",
    path: ["reminderTime"],
  })
  .transform((data) => ({
    ...data,
    followUpDate: data.followUpDate ? toDate(data.followUpDate) : undefined,
    followUpTime: toDateTime(data.followUpTime),
    reminderTime: toDateTime(data.reminderTime),
  }));

export const updateFollowUpSchema = z
  .object({
    type: z.enum(followUpTypes).optional(),
    followUpDate: isoDateString.optional(),
    followUpTime: isoDateTimeString.optional(),
    reminderTime: isoDateTimeString.optional(),
    message: z.string().max(2000, "Message must be at most 2000 characters").trim().nullable().optional(),
    outcome: z.string().max(2000, "Outcome must be at most 2000 characters").trim().nullable().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "At least one field is required",
    path: ["root"],
  })
  .superRefine((data, ctx) => {
    if (!data.reminderTime || !data.followUpTime) return;
    if (!reminderBeforeFollowUp({ reminderTime: data.reminderTime, followUpTime: data.followUpTime })) {
      ctx.addIssue({
        code: "custom",
        path: ["reminderTime"],
        message: "reminderTime must be before or equal to followUpTime",
      });
    }
  })
  .transform((data) => ({
    ...data,
    followUpDate: data.followUpDate ? toDate(data.followUpDate) : data.followUpDate,
    followUpTime: data.followUpTime ? toDateTime(data.followUpTime) : data.followUpTime,
    reminderTime: data.reminderTime ? toDateTime(data.reminderTime) : data.reminderTime,
  }));

export const completeFollowUpSchema = z.object({
  outcome: z.string().max(2000, "Outcome must be at most 2000 characters").trim().nullable().optional(),
});

export const cancelFollowUpSchema = completeFollowUpSchema;

export const listFollowUpsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    leadInquiryId: z.string().uuid("Invalid lead inquiry id").optional(),
    status: z.enum(followUpStatuses).optional(),
    type: z.enum(followUpTypes).optional(),
    from: isoDateTimeString.optional(),
    to: isoDateTimeString.optional(),
    upcoming: z
      .enum(["true", "false", "1", "0"])
      .transform((v) => v === "true" || v === "1")
      .optional(),
  })
  .transform((data) => ({
    ...data,
    from: data.from ? toDateTime(data.from) : undefined,
    to: data.to ? toDateTime(data.to) : undefined,
  }));

export const followUpIdParamsSchema = z.object({
  id: z.string().uuid("Invalid follow-up id"),
});

export type CreateFollowUpInput = z.infer<typeof createFollowUpSchema>;
export type UpdateFollowUpInput = z.infer<typeof updateFollowUpSchema>;
export type CompleteFollowUpInput = z.infer<typeof completeFollowUpSchema>;
export type CancelFollowUpInput = z.infer<typeof cancelFollowUpSchema>;
export type ListFollowUpsQueryInput = z.infer<typeof listFollowUpsQuerySchema>;
export type FollowUpIdParams = z.infer<typeof followUpIdParamsSchema>;
