import type { Response } from "express";
import { ApiError, ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import * as service from "./subscription.service";
import { listMySubscriptionsQuerySchema } from "./subscription.validation";

const parse = (schema: any, data: unknown) => { const p = schema.safeParse(data ?? {}); if (!p.success) throw new ApiError(400, p.error.issues[0]?.message ?? "Invalid input"); return p.data; };

export const listMine = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.listMySubscriptions(req, parse(listMySubscriptionsQuerySchema, req.query))));
});
export const getMine = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.getMySubscription(req, String(req.params.id), parse(listMySubscriptionsQuerySchema, req.query))));
});
export const subscribe = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(201).json(new ApiResponse(201, await service.subscribe(req, req.body), "Subscription activated"));
});
export const cancel = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.cancelSubscription(req, String(req.params.id), req.body), "Subscription updated"));
});
