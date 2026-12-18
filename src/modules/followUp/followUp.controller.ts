import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import { requireSellerContext } from "../../helpers";
import { AuthRequest } from "../../types";
import type {
  CancelFollowUpInput,
  CompleteFollowUpInput,
  CreateFollowUpInput,
  ListFollowUpsQueryInput,
  UpdateFollowUpInput,
} from "./followUp.validation";
import * as followUpService from "./followUp.service";

const query = (req: AuthRequest) =>
  (req as any).validatedQuery as ListFollowUpsQueryInput;

const create = asyncHandler(async (req: AuthRequest, res: Response) => {
  const followUp = await followUpService.createFollowUp(
    requireSellerContext(req),
    req.body as CreateFollowUpInput
  );
  res.status(201).json(new ApiResponse(201, followUp, "Follow-up created"));
});

const list = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await followUpService.listFollowUps(requireSellerContext(req), query(req));
  res.status(200).json(new ApiResponse(200, result));
});

const today = asyncHandler(async (req: AuthRequest, res: Response) => {
  const reminders = await followUpService.listTodayReminders(requireSellerContext(req));
  res.status(200).json(new ApiResponse(200, reminders));
});

const getOne = asyncHandler(async (req: AuthRequest, res: Response) => {
  const followUp = await followUpService.getFollowUp(
    requireSellerContext(req),
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, followUp));
});

const update = asyncHandler(async (req: AuthRequest, res: Response) => {
  const followUp = await followUpService.updateFollowUp(
    requireSellerContext(req),
    String(req.params.id),
    req.body as UpdateFollowUpInput
  );
  res.status(200).json(new ApiResponse(200, followUp, "Follow-up updated"));
});

const complete = asyncHandler(async (req: AuthRequest, res: Response) => {
  const followUp = await followUpService.completeFollowUp(
    requireSellerContext(req),
    String(req.params.id),
    req.body as CompleteFollowUpInput
  );
  res.status(200).json(new ApiResponse(200, followUp, "Follow-up marked as done"));
});

const cancel = asyncHandler(async (req: AuthRequest, res: Response) => {
  const followUp = await followUpService.cancelFollowUp(
    requireSellerContext(req),
    String(req.params.id),
    req.body as CancelFollowUpInput
  );
  res.status(200).json(new ApiResponse(200, followUp, "Follow-up cancelled"));
});

const remove = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await followUpService.deleteFollowUp(
    requireSellerContext(req),
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, result.message));
});

export { create, list, today, getOne, update, complete, cancel, remove };
