import type { Response } from "express";
import { ApiError, ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import * as service from "./subscriptionPlan.service";
import { listSubscriptionPlansQuerySchema } from "./subscriptionPlan.validation";

export const listPublicPlans = asyncHandler(async (req: AuthRequest, res: Response) => {
  const parsed = listSubscriptionPlansQuerySchema.safeParse(req.query ?? {});
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid query");
  const result = await service.listPlans(parsed.data, { includeInactive: false });
  res.status(200).json(new ApiResponse(200, result));
});

export const getPublicPlan = asyncHandler(async (req: AuthRequest, res: Response) => {
  const plan = await service.getPlan(String(req.params.id), { includeInactive: false });
  res.status(200).json(new ApiResponse(200, plan));
});

export const adminListPlans = asyncHandler(async (req: AuthRequest, res: Response) => {
  const parsed = listSubscriptionPlansQuerySchema.safeParse(req.query ?? {});
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid query");
  const result = await service.listPlans(parsed.data, { includeInactive: true });
  res.status(200).json(new ApiResponse(200, result));
});

export const adminGetPlan = asyncHandler(async (req: AuthRequest, res: Response) => {
  const plan = await service.getPlan(String(req.params.id), { includeInactive: true });
  res.status(200).json(new ApiResponse(200, plan));
});

export const adminCreatePlan = asyncHandler(async (req: AuthRequest, res: Response) => {
  const plan = await service.createPlan(req.body);
  res.status(201).json(new ApiResponse(201, plan, "Subscription plan created"));
});

export const adminUpdatePlan = asyncHandler(async (req: AuthRequest, res: Response) => {
  const plan = await service.updatePlan(String(req.params.id), req.body);
  res.status(200).json(new ApiResponse(200, plan, "Subscription plan updated"));
});

export const adminDeletePlan = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await service.deletePlan(String(req.params.id));
  res.status(200).json(new ApiResponse(200, result));
});
