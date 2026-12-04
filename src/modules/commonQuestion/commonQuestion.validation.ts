import { z } from "zod";

export const commonQuestionStatuses = ["PENDING", "ANSWERED", "CLOSED"] as const;

export const commonQuestionTypes = [
  "BUYER_INDIVIDUAL",
  "BUYER_ORGANIZATION",
  "SELLER_PLATFORM",
] as const;

export type CommonQuestionStatusValue = (typeof commonQuestionStatuses)[number];
export type CommonQuestionTypeValue = (typeof commonQuestionTypes)[number];

const questionText = z
  .string()
  .min(10, "Question must be at least 10 characters")
  .max(1000, "Question must be under 1000 characters")
  .trim();

// Buyer -> Seller (INDIVIDUAL profile ya ORGANIZATION, dono support)
export const createBuyerSellerQuestionSchema = z
  .object({
    // INDIVIDUAL ya org ki shared SellerProfile — organizationId bhi bheja ja sakta hai
    sellerId: z.string().uuid("Invalid seller").optional(),
    organizationId: z.string().uuid("Invalid organization").optional(),
    // Property page se poocha ho to set hoga — seller profile se poochne par optional
    propertyId: z.string().uuid("Invalid property").optional(),
    question: questionText,
  })
  .refine((data) => Boolean(data.sellerId || data.organizationId), {
    message: "sellerId or organizationId is required",
    path: ["sellerId"],
  });

// Seller -> Platform
export const createSellerPlatformQuestionSchema = z.object({
  question: questionText,
});

// Asker sirf apna sawal edit kar sakta hai (PENDING status me)
export const updateCommonQuestionSchema = z.object({
  question: questionText,
});

export const answerCommonQuestionSchema = z.object({
  answer: z
    .string()
    .min(1, "Answer is required")
    .max(5000, "Answer must be under 5000 characters")
    .trim(),
});

export const updateCommonQuestionStatusSchema = z.object({
  status: z.enum(commonQuestionStatuses),
});

export const listCommonQuestionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(commonQuestionStatuses).optional(),
  propertyId: z.string().uuid("Invalid property").optional(),
});

export const commonQuestionIdParamsSchema = z.object({
  id: z.string().uuid("Invalid question id"),
});

export type CreateBuyerSellerQuestionInput = z.infer<typeof createBuyerSellerQuestionSchema>;
export type CreateSellerPlatformQuestionInput = z.infer<typeof createSellerPlatformQuestionSchema>;
export type UpdateCommonQuestionInput = z.infer<typeof updateCommonQuestionSchema>;
export type AnswerCommonQuestionInput = z.infer<typeof answerCommonQuestionSchema>;
export type UpdateCommonQuestionStatusInput = z.infer<typeof updateCommonQuestionStatusSchema>;
export type ListCommonQuestionsQueryInput = z.infer<typeof listCommonQuestionsQuerySchema>;
export type CommonQuestionIdParams = z.infer<typeof commonQuestionIdParamsSchema>;
