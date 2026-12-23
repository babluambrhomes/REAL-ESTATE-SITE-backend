import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { getPaginationParams, buildPagination } from "../../../helpers";
import type { Prisma } from "../../../generated/prisma/client";
import { resolveOwner, addOnOwnerWhere, assertTargetMatchesOwner } from "../monetization.helper";
import { createOrderForOwner } from "../payment/payment.service";
import type { AuthRequest } from "../../../types";

const select = {
  id: true, sellerProfileId: true, organizationId: true, addOnOptionId: true, targetEntityId: true,
  totalQuantity: true, remainingQuantity: true, startDate: true, endDate: true, status: true,
  createdByUserId: true, createdAt: true, updatedAt: true,
  addOnOption: { select: { id: true, label: true, price: true, currency: true, quantity: true, durationDays: true, config: true, addOn: { select: { id: true, code: true, name: true, category: true, applicableTo: true, config: true } } } },
} satisfies Prisma.AddOnSubscribedSelect;

export const listMine = async (req: AuthRequest, query: any) => {
  const owner = await resolveOwner(req, { organizationId: query.organizationId, requiredPermission: ["subscription:read"] });
  const { skip, take, page, limit } = getPaginationParams(query);
  const where: Prisma.AddOnSubscribedWhereInput = { ...addOnOwnerWhere(owner) };
  if (query.status) where.status = query.status;
  if (query.targetEntityId) where.targetEntityId = query.targetEntityId;
  const [data, total] = await Promise.all([
    prisma.addOnSubscribed.findMany({ where, skip, take, orderBy: { createdAt: "desc" }, select }),
    prisma.addOnSubscribed.count({ where }),
  ]);
  return { data, ...buildPagination(total, page, limit) };
};

export const getMine = async (req: AuthRequest, id: string, query: any) => {
  const owner = await resolveOwner(req, { organizationId: query.organizationId, requiredPermission: ["subscription:read"] });
  const row = await prisma.addOnSubscribed.findFirst({ where: { id, ...addOnOwnerWhere(owner) }, select });
  if (!row) throw new ApiError(404, "Add-on subscription not found");
  return row;
};

export const subscribe = async (req: AuthRequest, body: any) => {
  const owner = await resolveOwner(req, { organizationId: body.organizationId, requiredPermission: ["subscription:manage"] });
  const option = await prisma.addOnOption.findUnique({
    where: { id: body.addOnOptionId },
    select: { id: true, isActive: true, quantity: true, durationDays: true, price: true, currency: true, addOn: { select: { id: true, isActive: true, applicableTo: true, category: true, config: true } } },
  });
  if (!option || !option.isActive || !option.addOn.isActive) throw new ApiError(404, "Add-on option not found or inactive");
  assertTargetMatchesOwner(option.addOn.applicableTo, owner);

  const targetType = (option.addOn.config as any)?.targetType;
  if (targetType === "PROPERTY") {
    if (!body.targetEntityId) throw new ApiError(400, "targetEntityId (property) is required for this add-on");
    const propWhere = owner.kind === "INDIVIDUAL"
      ? { id: body.targetEntityId, userId: req.user!.id, organizationId: null }
      : { id: body.targetEntityId, organizationId: owner.organizationId };
    const property = await prisma.property.findFirst({ where: propWhere as any, select: { id: true } });
    if (!property) throw new ApiError(404, "Target property not found for this owner");
  }

  const price = Number(option.price);
  if (price > 0) {
    const payment = await createOrderForOwner(req, owner, {
      purpose: "ADD_ON",
      addOnOptionId: option.id,
      targetEntityId: body.targetEntityId ?? null,
      idempotencyKey: body.idempotencyKey ?? null,
      source: "add-on-subscribe-endpoint",
    });
    return { requiresPayment: true, payment };
  }

  const now = new Date();
  const endDate = option.durationDays ? new Date(now.getTime() + option.durationDays * 24 * 60 * 60 * 1000) : null;
  return prisma.addOnSubscribed.create({
    data: {
      sellerProfileId: owner.sellerProfileId,
      organizationId: owner.organizationId,
      addOnOptionId: option.id,
      targetEntityId: body.targetEntityId ?? null,
      totalQuantity: option.quantity ?? null,
      remainingQuantity: option.quantity ?? null,
      startDate: now,
      endDate,
      status: "ACTIVE",
      createdByUserId: req.user!.id,
    },
    select,
  });
};

export const cancel = async (req: AuthRequest, id: string, body: any) => {
  const owner = await resolveOwner(req, { organizationId: body.organizationId, requiredPermission: ["subscription:manage", "subscription:cancel"] });
  const existing = await prisma.addOnSubscribed.findFirst({ where: { id, ...addOnOwnerWhere(owner) }, select: { id: true, status: true } });
  if (!existing) throw new ApiError(404, "Add-on subscription not found");
  if (existing.status !== "ACTIVE") throw new ApiError(400, "Only active add-on can be cancelled");
  return prisma.addOnSubscribed.update({ where: { id }, data: { status: "EXPIRED", endDate: new Date() }, select });
};
