import type { Response } from "express";
import { ApiError, ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import * as service from "./addOn.service";
import { listAddOnsQuerySchema } from "./addOn.validation";

const parse = (schema: any, data: unknown) => { const p = schema.safeParse(data ?? {}); if (!p.success) throw new ApiError(400, p.error.issues[0]?.message ?? "Invalid query"); return p.data; };

export const listPublicAddOns = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.listAddOns(parse(listAddOnsQuerySchema, req.query), { includeInactive: false }))); });
export const getPublicAddOn = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.getAddOn(String(req.params.id), { includeInactive: false }))); });
export const adminListAddOns = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.listAddOns(parse(listAddOnsQuerySchema, req.query), { includeInactive: true }))); });
export const adminGetAddOn = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.getAddOn(String(req.params.id), { includeInactive: true }))); });
export const adminCreateAddOn = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(201).json(new ApiResponse(201, await service.createAddOn(req.body), "Add-on created")); });
export const adminUpdateAddOn = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.updateAddOn(String(req.params.id), req.body), "Add-on updated")); });
export const adminDeleteAddOn = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.deleteAddOn(String(req.params.id)))); });
export const adminCreateOption = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(201).json(new ApiResponse(201, await service.createOption(String(req.params.addOnId), req.body), "Add-on option created")); });
export const adminUpdateOption = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.updateOption(String(req.params.addOnId), String(req.params.optionId), req.body), "Add-on option updated")); });
export const adminDeleteOption = asyncHandler(async (req: AuthRequest, res: Response) => {
  res.status(200).json(new ApiResponse(200, await service.deleteOption(String(req.params.addOnId), String(req.params.optionId)))); });
