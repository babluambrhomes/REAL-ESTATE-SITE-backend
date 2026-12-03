import { z } from "zod";

export const centralQuestionStatuses = ["PENDING", "ANSWERED", "CLOSED"] as const;

export const centralQuestionTypes = ["BUYER_SELLER", "SELLER_PLATFORM"] as const;

export type CentralQuestionStatusValue = (typeof centralQuestionStatuses)[number];
export type CentralQuestionTypeValue = (typeof centralQuestionTypes)[number];

const questionText = z
  .string()
  .min(10, "Question must be at least 10 characters")
  .max(1000, "Question must be under 1000 characters")
  .trim();

// Buyer -> Seller
export const createBuyerSellerQuestionSchema = z.object({
  // Sawal hamesha ek seller ko jata hai
  sellerId: z.string().uuid("Invalid seller"),
  // Property page se poocha ho to set hoga — seller profile se poochne par optional
  propertyId: z.string().uuid("Invalid property").optional(),
  question: questionText,
});

// Seller -> Platform
export const createSellerPlatformQuestionSchema = z.object({
  question: questionText,
});

// Asker sirf apna sawal edit kar sakta hai (PENDING status me)
export const updateCentralQuestionSchema = z.object({
  question: questionText,
});

export const answerCentralQuestionSchema = z.object({
  answer: z
    .string()
    .min(1, "Answer is required")
    .max(5000, "Answer must be under 5000 characters")
    .trim(),
});

export const updateCentralQuestionStatusSchema = z.object({
  status: z.enum(centralQuestionStatuses),
});

export const listCentralQuestionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(centralQuestionStatuses).optional(),
  propertyId: z.string().uuid("Invalid property").optional(),
});

export const centralQuestionIdParamsSchema = z.object({
  id: z.string().uuid("Invalid question id"),
});

export type CreateBuyerSellerQuestionInput = z.infer<typeof createBuyerSellerQuestionSchema>;
export type CreateSellerPlatformQuestionInput = z.infer<typeof createSellerPlatformQuestionSchema>;
export type UpdateCentralQuestionInput = z.infer<typeof updateCentralQuestionSchema>;
export type AnswerCentralQuestionInput = z.infer<typeof answerCentralQuestionSchema>;
export type UpdateCentralQuestionStatusInput = z.infer<typeof updateCentralQuestionStatusSchema>;
export type ListCentralQuestionsQueryInput = z.infer<typeof listCentralQuestionsQuerySchema>;
export type CentralQuestionIdParams = z.infer<typeof centralQuestionIdParamsSchema>;
