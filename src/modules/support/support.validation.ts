import { z } from "zod";

export const supportTicketStatuses = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_ON_CUSTOMER",
  "RESOLVED",
  "CLOSED",
  "REOPENED",
] as const;

export const supportPriorities = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export const supportChannels = ["WEB", "EMAIL", "PHONE", "WHATSAPP", "CHAT"] as const;

const subjectSchema = z.string().min(3, "Subject must be at least 3 characters").max(200).trim();
const messageSchema = z.string().min(10, "Message must be at least 10 characters").max(5000).trim();
const categorySchema = z.string().max(100, "Category must be under 100 characters").trim().optional();

export const createSupportTicketSchema = z.object({
  subject: subjectSchema,
  message: messageSchema,
  category: categorySchema,
  priority: z.enum(supportPriorities).optional(),
  channel: z.enum(supportChannels).optional(),
  organizationId: z.string().uuid("Invalid organization").optional(),
});

export const createTicketAsSupportSchema = z
  .object({
    userId: z.string().uuid("Invalid user").optional(),
    name: z.string().min(2, "Name must be at least 2 characters").max(200).trim().optional(),
    email: z.string().email("Enter a valid email").trim().toLowerCase().optional(),
    phone: z.string().min(6, "Phone must be at least 6 characters").max(20).trim().optional(),
    subject: subjectSchema,
    message: messageSchema,
    category: categorySchema,
    priority: z.enum(supportPriorities).optional(),
    channel: z.enum(supportChannels).optional(),
    organizationId: z.string().uuid("Invalid organization").optional(),
    sellerId: z.string().uuid("Invalid seller").optional(),
    assignedToUserId: z.string().uuid("Invalid user").optional(),
  })
  .refine((data) => Boolean(data.userId) || Boolean(data.name && (data.email || data.phone)), {
    message: "Provide userId, or name with email/phone",
    path: ["userId"],
  });

export const listSupportTicketsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(supportTicketStatuses).optional(),
  priority: z.enum(supportPriorities).optional(),
  channel: z.enum(supportChannels).optional(),
  category: z.string().max(100).trim().optional(),
  assignedToUserId: z.string().uuid("Invalid user").optional(),
  organizationId: z.string().uuid("Invalid organization").optional(),
  sellerId: z.string().uuid("Invalid seller").optional(),
});

export const updateSupportTicketStatusSchema = z.object({
  status: z.enum(supportTicketStatuses),
});

export const assignSupportTicketSchema = z.object({
  assignedToUserId: z.string().uuid("Invalid user").nullable(),
});

export const replySupportTicketSchema = z.object({
  backendReply: z.string().min(1, "Reply is required").max(10000).trim(),
});

export const feedbackSupportTicketSchema = z.object({
  rating: z
    .number()
    .int()
    .min(1, "Rating must be between 1 and 5")
    .max(5, "Rating must be between 1 and 5"),
  feedbackComment: z.string().max(5000).trim().optional(),
});

export const supportTicketIdParamsSchema = z.object({
  id: z.string().uuid("Invalid support ticket id"),
});

export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;
export type CreateTicketAsSupportInput = z.infer<typeof createTicketAsSupportSchema>;
export type ListSupportTicketsQueryInput = z.infer<typeof listSupportTicketsQuerySchema>;
export type UpdateSupportTicketStatusInput = z.infer<typeof updateSupportTicketStatusSchema>;
export type AssignSupportTicketInput = z.infer<typeof assignSupportTicketSchema>;
export type ReplySupportTicketInput = z.infer<typeof replySupportTicketSchema>;
export type FeedbackSupportTicketInput = z.infer<typeof feedbackSupportTicketSchema>;
