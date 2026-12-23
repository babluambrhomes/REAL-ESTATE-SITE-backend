import type { Response } from "express";
import { ApiError, ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import * as service from "./addOnSubscription.service";
import { listMyAddOnSubscriptionsQuerySchema } from "./addOnSubscription.validation";

const parse = (schema: any, data: unknown) => { const p = schema.safeParse(data ?? {}); if (!p.success) throw new ApiError(400, p.error.issues[0]?.message ?? "Invalid input"); return p.data; };

export const listMine = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.listMine(req, parse(listMyAddOnSubscriptionsQuerySchema, req.query))));
});
export const getMine = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.getMine(req, String(req.params.id), req.query as any)));
});
export const subscribe = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(201).json(new ApiResponse(201, await service.subscribe(req, req.body), "Add-on activated"));
});
export const cancel = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.cancel(req, String(req.params.id), req.body), "Add-on updated"));
});
