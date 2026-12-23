import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { getPaginationParams, buildPagination } from "../../../helpers";
import type { Prisma } from "../../../generated/prisma/client";
import { SubscriptionStatus } from "../../../generated/prisma/enums";
import { resolveOwner, ownerWhere, assertTargetMatchesOwner, computePeriodEnd } from "../monetization.helper";
import { createOrderForOwner } from "../payment/payment.service";
import type { AuthRequest } from "../../../types";

const select = {
  id: true, sellerProfileId: true, organizationId: true, planId: true, billingCycle: true, status: true,
  currentPeriodStart: true, currentPeriodEnd: true, cancelAtPeriodEnd: true, canceledAt: true, endedAt: true, autoRenew: true,
  createdByUserId: true, createdAt: true, updatedAt: true,
  plan: { select: { id: true, code: true, name: true, target: true, billingCycle: true, price: true, currency: true, limits: true, features: true } },
} satisfies Prisma.SubscriptionPlanSubscribedSelect;

export const listMySubscriptions = async (req: AuthRequest, query: any) => {
  const owner = await resolveOwner(req, { organizationId: query.organizationId, requiredPermission: ["subscription:read"] });
  const { skip, take, page, limit } = getPaginationParams(query);
  const where: Prisma.SubscriptionPlanSubscribedWhereInput = { ...ownerWhere(owner) };
  if (query.status) where.status = query.status;
  const [data, total] = await Promise.all([
    prisma.subscriptionPlanSubscribed.findMany({ where, skip, take, orderBy: { createdAt: "desc" }, select }),
    prisma.subscriptionPlanSubscribed.count({ where }),
  ]);
  return { data, ...buildPagination(total, page, limit) };
};

export const getMySubscription = async (req: AuthRequest, id: string, query: any) => {
  const owner = await resolveOwner(req, { organizationId: query.organizationId, requiredPermission: ["subscription:read"] });
  const row = await prisma.subscriptionPlanSubscribed.findFirst({ where: { id, ...ownerWhere(owner) }, select });
  if (!row) throw new ApiError(404, "Subscription not found");
  return row;
};

export const subscribe = async (req: AuthRequest, body: any) => {
  const owner = await resolveOwner(req, { organizationId: body.organizationId, requiredPermission: ["subscription:manage"] });
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: body.planId }, select: { id: true, target: true, billingCycle: true, isActive: true, price: true, currency: true } });
  if (!plan || !plan.isActive) throw new ApiError(404, "Subscription plan not found or inactive");
  assertTargetMatchesOwner(plan.target, owner);

  const price = Number(plan.price);
  if (price > 0) {
    const payment = await createOrderForOwner(req, owner, {
      purpose: "SUBSCRIPTION",
      planId: plan.id,
      idempotencyKey: body.idempotencyKey ?? null,
      autoRenew: body.autoRenew ?? true,
      source: "subscribe-endpoint",
    });
    return { requiresPayment: true, payment };
  }

  const now = new Date();
  const periodEnd = computePeriodEnd(now, plan.billingCycle);
  return prisma.$transaction(async (tx) => {
    await tx.subscriptionPlanSubscribed.updateMany({
      where: { ...ownerWhere(owner), status: SubscriptionStatus.ACTIVE },
      data: { status: SubscriptionStatus.CANCELED, canceledAt: now, endedAt: now, cancelAtPeriodEnd: false, autoRenew: false },
    });
    return tx.subscriptionPlanSubscribed.create({
      data: {
        sellerProfileId: owner.sellerProfileId,
        organizationId: owner.organizationId,
        planId: plan.id,
        billingCycle: plan.billingCycle,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        autoRenew: body.autoRenew ?? true,
        cancelAtPeriodEnd: false,
        createdByUserId: req.user!.id,
      },
      select,
    });
  });
};

export const cancelSubscription = async (req: AuthRequest, id: string, body: any) => {
  const owner = await resolveOwner(req, { organizationId: body.organizationId, requiredPermission: ["subscription:manage", "subscription:cancel"] });
  const existing = await prisma.subscriptionPlanSubscribed.findFirst({ where: { id, ...ownerWhere(owner) }, select: { id: true, status: true, currentPeriodEnd: true } });
  if (!existing) throw new ApiError(404, "Subscription not found");
  if (existing.status !== SubscriptionStatus.ACTIVE) throw new ApiError(400, "Only active subscription can be cancelled");
  const now = new Date();
  const cancelAtPeriodEnd = body.cancelAtPeriodEnd ?? true;
  const endNow = !cancelAtPeriodEnd || !existing.currentPeriodEnd;
  return prisma.subscriptionPlanSubscribed.update({
    where: { id },
    data: {
      cancelAtPeriodEnd,
      canceledAt: now,
      status: endNow ? SubscriptionStatus.CANCELED : SubscriptionStatus.ACTIVE,
      endedAt: endNow ? now : null,
      autoRenew: false,
    },
    select,
  });
};
