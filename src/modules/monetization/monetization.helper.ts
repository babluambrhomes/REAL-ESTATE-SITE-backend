import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import {
  assertIndividualPermission,
  assertOrgPermission,
} from "../../middlewares";
import {
  resolveIndividualContext,
  resolveOrgContext,
  resolveRequestedOrgId,
} from "../../helpers";
import type { Prisma } from "../../generated/prisma/client";
import { BillingCycle, TargetAudience } from "../../generated/prisma/enums";
import type { AuthRequest } from "../../types";

export type OwnerContext =
  | { kind: "INDIVIDUAL"; sellerProfileId: string; organizationId: null }
  | { kind: "ORGANIZATION"; sellerProfileId: null; organizationId: string };

type OwnerPermissionOptions = {
  organizationId?: string;
  requiredPermission?: string[];
};

const individualPermissionKeys = (keys: string[]): string[] =>
  keys.map((key) => (key === "subscription:cancel" ? "subscription:manage" : key));

export const resolveOwner = async (
  req: AuthRequest,
  opts?: OwnerPermissionOptions
): Promise<OwnerContext> => {
  const userId = req.user?.id;
  if (!userId) throw new ApiError(401, "Not authenticated");

  const keys = opts?.requiredPermission ?? ["subscription:read"];
  const organizationId = opts?.organizationId ?? resolveRequestedOrgId(req);

  if (organizationId) {
    const ctx = await resolveOrgContext(userId, organizationId);
    if (!ctx.organizationId) throw new ApiError(403, "Organization context required");
    await assertOrgPermission(userId, ctx.organizationId, keys);
    return {
      kind: "ORGANIZATION",
      sellerProfileId: null,
      organizationId: ctx.organizationId,
    };
  }

  const hasIndividualSeller = await prisma.sellerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (hasIndividualSeller) {
    const ctx = await resolveIndividualContext(userId);
    await assertIndividualPermission(userId, individualPermissionKeys(keys));
    return {
      kind: "INDIVIDUAL",
      sellerProfileId: ctx.sellerId,
      organizationId: null,
    };
  }

  const ctx = await resolveOrgContext(userId, undefined);
  if (!ctx.organizationId) throw new ApiError(403, "Organization context required");
  await assertOrgPermission(userId, ctx.organizationId, keys);
  return {
    kind: "ORGANIZATION",
    sellerProfileId: null,
    organizationId: ctx.organizationId,
  };
};

export const ownerWhere = (
  owner: OwnerContext
): Prisma.SubscriptionPlanSubscribedWhereInput =>
  owner.kind === "INDIVIDUAL"
    ? { sellerProfileId: owner.sellerProfileId }
    : { organizationId: owner.organizationId };

export const addOnOwnerWhere = (
  owner: OwnerContext
): Prisma.AddOnSubscribedWhereInput =>
  owner.kind === "INDIVIDUAL"
    ? { sellerProfileId: owner.sellerProfileId }
    : { organizationId: owner.organizationId };

export const assertTargetMatchesOwner = (
  target: TargetAudience,
  owner: OwnerContext
): void => {
  if (target === TargetAudience.ALL) return;

  if (
    owner.kind === "INDIVIDUAL" &&
    target !== TargetAudience.INDIVIDUAL
  ) {
    throw new ApiError(400, "Plan/add-on is not available for individual sellers");
  }

  if (
    owner.kind === "ORGANIZATION" &&
    target !== TargetAudience.ORGANIZATION
  ) {
    throw new ApiError(400, "Plan/add-on is not available for organizations");
  }
};

export const computePeriodEnd = (
  start: Date,
  billingCycle: BillingCycle
): Date | null => {
  if (billingCycle === BillingCycle.ONE_TIME) return null;

  const end = new Date(start);
  if (billingCycle === BillingCycle.MONTHLY) end.setMonth(end.getMonth() + 1);
  else if (billingCycle === BillingCycle.YEARLY) end.setFullYear(end.getFullYear() + 1);
  else return null;

  return end;
};
