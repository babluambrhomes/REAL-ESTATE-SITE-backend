import { Request, Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import { AuthRequest } from "../../types";
import {
  CreateSupportTicketInput,
  CreateTicketAsSupportInput,
  ListSupportTicketsQueryInput,
  UpdateSupportTicketStatusInput,
  AssignSupportTicketInput,
  ReplySupportTicketInput,
  FeedbackSupportTicketInput,
} from "./support.validation";
import * as supportService from "./support.service";

const createTicket = asyncHandler(async (req: AuthRequest, res: Response) => {
  const ticket = await supportService.createTicket(req.body as CreateSupportTicketInput, {
    userId: req.user!.id,
    sellerId: req.sellerId ?? null,
    organizationId: req.organizationId ?? null,
  });
  res.status(201).json(new ApiResponse(201, ticket, "Support ticket created"));
});

const listMyTickets = asyncHandler(async (req: AuthRequest, res: Response) => {
  const tickets = await supportService.listMyTickets(
    req.user!.id,
    (req as any).validatedQuery as ListSupportTicketsQueryInput
  );
  res.status(200).json(new ApiResponse(200, tickets));
});

const getMyTicket = asyncHandler(async (req: AuthRequest, res: Response) => {
  const ticket = await supportService.getMyTicket(req.user!.id, String(req.params.id));
  res.status(200).json(new ApiResponse(200, ticket));
});

const submitFeedback = asyncHandler(async (req: AuthRequest, res: Response) => {
  const ticket = await supportService.submitFeedback(
    req.user!.id,
    String(req.params.id),
    req.body as FeedbackSupportTicketInput
  );
  res.status(200).json(new ApiResponse(200, ticket, "Feedback submitted"));
});

const createTicketAsSupport = asyncHandler(async (req: AuthRequest, res: Response) => {
  const ticket = await supportService.createTicketAsSupport(req.body as CreateTicketAsSupportInput);
  res.status(201).json(new ApiResponse(201, ticket, "Support ticket created on behalf of user"));
});

const listPlatformTickets = asyncHandler(async (req: Request, res: Response) => {
  const tickets = await supportService.listPlatformTickets(
    (req as any).validatedQuery as ListSupportTicketsQueryInput
  );
  res.status(200).json(new ApiResponse(200, tickets));
});

const getPlatformStats = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await supportService.getPlatformStats();
  res.status(200).json(new ApiResponse(200, stats));
});

const getTicketById = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await supportService.getTicketById(String(req.params.id));
  res.status(200).json(new ApiResponse(200, ticket));
});

const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await supportService.updateStatus(
    String(req.params.id),
    req.body as UpdateSupportTicketStatusInput
  );
  res.status(200).json(new ApiResponse(200, ticket, "Support ticket status updated"));
});

const assignTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await supportService.assignTicket(
    String(req.params.id),
    req.body as AssignSupportTicketInput
  );
  res.status(200).json(new ApiResponse(200, ticket, "Support ticket assigned"));
});

const replyTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await supportService.replyTicket(
    String(req.params.id),
    req.body as ReplySupportTicketInput
  );
  res.status(200).json(new ApiResponse(200, ticket, "Reply saved"));
});

export {
  createTicket,
  listMyTickets,
  getMyTicket,
  submitFeedback,
  createTicketAsSupport,
  listPlatformTickets,
  getPlatformStats,
  getTicketById,
  updateStatus,
  assignTicket,
  replyTicket,
};
