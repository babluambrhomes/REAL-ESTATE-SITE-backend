import type { Response } from "express";
import { ApiError, ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import * as service from "./payment.service";
import { createPaymentOrderSchema, confirmManualPaymentSchema, listMyPaymentsQuerySchema } from "./payment.validation";

const parse = (schema: any, data: unknown) => { const p = schema.safeParse(data ?? {}); if (!p.success) throw new ApiError(400, p.error.issues[0]?.message ?? "Invalid input"); return p.data; };

export const listMine = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.listMyPayments(req, parse(listMyPaymentsQuerySchema, req.query))));
});

export const createOrder = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(201).json(new ApiResponse(201, await service.createOrder(req, parse(createPaymentOrderSchema, req.body)), "Payment order created"));
});

export const confirmManual = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.confirmManualPayment(req, parse(confirmManualPaymentSchema, req.body)), "Payment updated"));
});


