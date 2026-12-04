import { z } from "zod";

export const createFaqSchema = z.object({
  question: z.string().min(1, "Question is required").max(500).trim(),
  answer: z.string().min(1, "Answer is required").max(5000).trim(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const updateFaqSchema = createFaqSchema.partial();

export const listFaqsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export const faqIdParamsSchema = z.object({
  id: z.string().uuid("Invalid FAQ id"),
});

export type CreateFaqInput = z.infer<typeof createFaqSchema>;
export type UpdateFaqInput = z.infer<typeof updateFaqSchema>;
export type ListFaqsQueryInput = z.infer<typeof listFaqsQuerySchema>;
export type FaqIdParams = z.infer<typeof faqIdParamsSchema>;
