import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { buildPagination, getPaginationParams, isUniqueViolation } from "../../../helpers";
import { resolveOwner, assertTargetMatchesOwner, computePeriodEnd, ownerWhere } from "../monetization.helper";
import type { AuthRequest } from "../../../types";
import { PaymentPurpose, PaymentProvider, PaymentStatus, SubscriptionStatus } from "../../../generated/prisma/enums";
import type { Prisma } from "../../../generated/prisma/client";
import type { OwnerContext } from "../monetization.helper";

const paymentSelect = {
  id: true, purpose: true, status: true, amount: true, currency: true, provider: true, providerOrderId: true, providerPaymentId: true,
  planId: true, addOnOptionId: true, subscriptionPlanSubscribedId: true, addOnSubscribedId: true, receipt: true, idempotencyKey: true,
  paidAt: true, failedAt: true, createdAt: true, updatedAt: true,
} satisfies Prisma.PaymentSelect;

const makeReceipt = () => `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const ownerScope = (owner: OwnerContext) =>
  owner.kind === "INDIVIDUAL" ? { sellerProfileId: owner.sellerProfileId } : { organizationId: owner.organizationId };

const ownerOwnsPayment = (owner: OwnerContext, payment: { sellerProfileId: string | null; organizationId: string | null }) =>
  owner.kind === "INDIVIDUAL" ? payment.sellerProfileId === owner.sellerProfileId : payment.organizationId === owner.organizationId;

const findIdempotentPayment = async (owner: OwnerContext, idempotencyKey: string) =>
  prisma.payment.findFirst({
    where: { idempotencyKey, ...ownerScope(owner) },
    select: paymentSelect,
  });

const createPaymentIdempotent = async (owner: OwnerContext, idempotencyKey: string | null, data: Prisma.PaymentUncheckedCreateInput) => {
  if (idempotencyKey) {
    const existing = await findIdempotentPayment(owner, idempotencyKey);
    if (existing) return existing;
  }
  try {
    return await prisma.payment.create({ data, select: paymentSelect });
  } catch (err) {
    if (idempotencyKey && isUniqueViolation(err)) {
      const existing = await findIdempotentPayment(owner, idempotencyKey);
      if (existing) return existing;
      throw new ApiError(409, "Idempotency key already used for a different owner/payment");
    }
    throw err;
  }
};

export const listMyPayments = async (req: AuthRequest, query: any) => {
  const owner = await resolveOwner(req, { organizationId: query.organizationId, requiredPermission: ["subscription:read"] });
  const { skip, take, page, limit } = getPaginationParams(query);
  const where: Prisma.PaymentWhereInput = { ...ownerScope(owner) };
  if (query.status) where.status = query.status;
  if (query.purpose) where.purpose = query.purpose;
  const [data, total] = await Promise.all([
    prisma.payment.findMany({ where, skip, take, orderBy: { createdAt: "desc" }, select: paymentSelect }),
    prisma.payment.count({ where }),
  ]);
  return { data, ...buildPagination(total, page, limit) };
};

type CreateOrderInput = {
  purpose: "SUBSCRIPTION" | "ADD_ON";
  planId?: string;
  addOnOptionId?: string;
  targetEntityId?: string | null;
  idempotencyKey?: string | null;
  autoRenew?: boolean;
  source?: string;
};

export const createOrderForOwner = async (req: AuthRequest, owner: OwnerContext, body: CreateOrderInput) => {
  const idempotencyKey = body.idempotencyKey ?? null;

  if (body.purpose === "SUBSCRIPTION") {
    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: body.planId }, select: { id: true, target: true, isActive: true, price: true, currency: true } });
    if (!plan || !plan.isActive) throw new ApiError(404, "Subscription plan not found or inactive");
    assertTargetMatchesOwner(plan.target, owner);
    if (idempotencyKey) {
      const existing = await findIdempotentPayment(owner, idempotencyKey);
      if (existing) return existing;
    }
    const pending = await prisma.payment.findFirst({
      where: { ...ownerScope(owner), purpose: PaymentPurpose.SUBSCRIPTION, planId: plan.id, status: PaymentStatus.PENDING },
      select: paymentSelect,
    });
    if (pending) return pending;
    return createPaymentIdempotent(owner, idempotencyKey, {
      sellerProfileId: owner.sellerProfileId, organizationId: owner.organizationId, payerUserId: req.user!.id,
      purpose: PaymentPurpose.SUBSCRIPTION, status: PaymentStatus.PENDING, planId: plan.id,
      subtotal: plan.price, amount: plan.price, currency: plan.currency, provider: PaymentProvider.MANUAL,
      receipt: makeReceipt(), idempotencyKey, metadata: { source: body.source ?? "manual-order", autoRenew: body.autoRenew ?? true } as Prisma.InputJsonValue,
    });
  }

  const option = await prisma.addOnOption.findUnique({
    where: { id: body.addOnOptionId },
    select: { id: true, isActive: true, price: true, currency: true, addOn: { select: { isActive: true, applicableTo: true, config: true } } },
  });
  if (!option || !option.isActive || !option.addOn.isActive) throw new ApiError(404, "Add-on option not found or inactive");
  assertTargetMatchesOwner(option.addOn.applicableTo, owner);
  const targetType = (option.addOn.config as any)?.targetType;
  if (targetType === "PROPERTY") {
    if (!body.targetEntityId) throw new ApiError(400, "targetEntityId (property) is required for this add-on");
    const propWhere = owner.kind === "INDIVIDUAL" ? { id: body.targetEntityId, userId: req.user!.id, organizationId: null } : { id: body.targetEntityId, organizationId: owner.organizationId };
    const property = await prisma.property.findFirst({ where: propWhere as any, select: { id: true } });
    if (!property) throw new ApiError(404, "Target property not found for this owner");
  }
  if (idempotencyKey) {
    const existing = await findIdempotentPayment(owner, idempotencyKey);
    if (existing) return existing;
  }
  const pending = await prisma.payment.findFirst({
    where: {
      ...ownerScope(owner), purpose: PaymentPurpose.ADD_ON, addOnOptionId: option.id, status: PaymentStatus.PENDING,
      ...((option.addOn.config as any)?.targetType === "PROPERTY" ? { metadata: { path: ["targetEntityId"], equals: body.targetEntityId ?? null } } : {}),
    } as any,
    select: paymentSelect,
  });
  if (pending) return pending;
  return createPaymentIdempotent(owner, idempotencyKey, {
    sellerProfileId: owner.sellerProfileId, organizationId: owner.organizationId, payerUserId: req.user!.id,
    purpose: PaymentPurpose.ADD_ON, status: PaymentStatus.PENDING, addOnOptionId: option.id,
    subtotal: option.price, amount: option.price, currency: option.currency, provider: PaymentProvider.MANUAL,
    receipt: makeReceipt(), idempotencyKey, metadata: { source: body.source ?? "manual-order", targetEntityId: body.targetEntityId ?? null } as Prisma.InputJsonValue,
  });
};

export const createOrder = async (req: AuthRequest, body: any) => {
  const owner = await resolveOwner(req, { organizationId: body.organizationId, requiredPermission: ["subscription:manage"] });
  return createOrderForOwner(req, owner, { ...body, source: "manual-order" });
};

const activateSubscriptionFromPayment = async (tx: Prisma.TransactionClient, payment: any) => {
  if (payment.subscriptionPlanSubscribedId) return payment.subscriptionPlanSubscribedId;
  const plan = await tx.subscriptionPlan.findUnique({ where: { id: payment.planId! }, select: { id: true, billingCycle: true } });
  if (!plan) throw new ApiError(404, "Plan not found");
  const now = new Date();
  const periodEnd = computePeriodEnd(now, plan.billingCycle);
  const owner = payment.sellerProfileId
    ? { kind: "INDIVIDUAL" as const, sellerProfileId: payment.sellerProfileId, organizationId: null }
    : { kind: "ORGANIZATION" as const, sellerProfileId: null, organizationId: payment.organizationId };
  await tx.subscriptionPlanSubscribed.updateMany({
    where: { ...ownerWhere(owner), status: SubscriptionStatus.ACTIVE },
    data: { status: SubscriptionStatus.CANCELED, canceledAt: now, endedAt: now, cancelAtPeriodEnd: false, autoRenew: false },
  });
  const meta = (payment.metadata && typeof payment.metadata === "object") ? (payment.metadata as any) : {};
  const sub = await tx.subscriptionPlanSubscribed.create({
    data: {
      sellerProfileId: owner.sellerProfileId, organizationId: owner.organizationId, planId: plan.id,
      billingCycle: plan.billingCycle, status: SubscriptionStatus.ACTIVE, currentPeriodStart: now, currentPeriodEnd: periodEnd,
      autoRenew: meta.autoRenew ?? true, cancelAtPeriodEnd: false, createdByUserId: payment.payerUserId,
    },
    select: { id: true },
  });
  return sub.id;
};

const activateAddOnFromPayment = async (tx: Prisma.TransactionClient, payment: any) => {
  if (payment.addOnSubscribedId) return payment.addOnSubscribedId;
  const option = await tx.addOnOption.findUnique({
    where: { id: payment.addOnOptionId! },
    select: { id: true, quantity: true, durationDays: true, addOn: { select: { config: true } } },
  });
  if (!option) throw new ApiError(404, "Add-on option not found");
  const now = new Date();
  const endDate = option.durationDays ? new Date(now.getTime() + option.durationDays * 24 * 60 * 60 * 1000) : null;
  const meta = (payment.metadata && typeof payment.metadata === "object") ? payment.metadata as any : {};
  const row = await tx.addOnSubscribed.create({
    data: {
      sellerProfileId: payment.sellerProfileId, organizationId: payment.organizationId, addOnOptionId: option.id,
      targetEntityId: meta.targetEntityId ?? null, totalQuantity: option.quantity ?? null, remainingQuantity: option.quantity ?? null,
      startDate: now, endDate, status: "ACTIVE", createdByUserId: payment.payerUserId,
    },
    select: { id: true },
  });
  return row.id;
};

export const confirmManualPayment = async (req: AuthRequest, body: any) => {
  const payment = await prisma.payment.findUnique({ where: { id: body.paymentId } });
  if (!payment) throw new ApiError(404, "Payment not found");
  const owner = await resolveOwner(req, { organizationId: (payment.organizationId ?? undefined) as any, requiredPermission: ["subscription:manage"] });
  if (!ownerOwnsPayment(owner, payment)) throw new ApiError(403, "Not allowed for this payment");

  if (payment.status === PaymentStatus.SUCCESS) {
    return prisma.payment.findUnique({ where: { id: payment.id }, select: paymentSelect });
  }
  if (!body.success) {
    const failed = await prisma.payment.updateMany({
      where: { id: payment.id, status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] } },
      data: { status: PaymentStatus.FAILED, failedAt: new Date(), failureReason: body.failureReason ?? "Manual confirmation failed", providerPaymentId: body.providerPaymentId ?? null },
    });
    if (failed.count === 0) {
      const fresh = await prisma.payment.findUnique({ where: { id: payment.id }, select: paymentSelect });
      if (!fresh) throw new ApiError(404, "Payment not found");
      return fresh;
    }
    return prisma.payment.findUnique({ where: { id: payment.id }, select: paymentSelect });
  }

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: { in: [PaymentStatus.PENDING, PaymentStatus.PROCESSING] } },
      data: { status: PaymentStatus.PROCESSING, providerPaymentId: body.providerPaymentId ?? null },
    });
    const fresh = await tx.payment.findUnique({ where: { id: payment.id } });
    if (!fresh) throw new ApiError(404, "Payment not found");
    if (fresh.status === PaymentStatus.SUCCESS) return tx.payment.findUnique({ where: { id: fresh.id }, select: paymentSelect });
    if (claimed.count === 0) {
      if (fresh.status === PaymentStatus.PROCESSING) throw new ApiError(409, "Payment confirmation already in progress");
      throw new ApiError(400, "Payment cannot be confirmed in current state");
    }

    let subId: string | null = fresh.subscriptionPlanSubscribedId;
    let addonId: string | null = fresh.addOnSubscribedId;
    if (fresh.purpose === PaymentPurpose.SUBSCRIPTION) subId = await activateSubscriptionFromPayment(tx, fresh);
    else addonId = await activateAddOnFromPayment(tx, fresh);

    return tx.payment.update({
      where: { id: fresh.id },
      data: {
        status: PaymentStatus.SUCCESS, paidAt: new Date(), providerPaymentId: body.providerPaymentId ?? fresh.providerPaymentId ?? `manual_${fresh.id}`,
        subscriptionPlanSubscribedId: subId, addOnSubscribedId: addonId, failureReason: null, failureCode: null,
      },
      select: paymentSelect,
    });
  });
};
