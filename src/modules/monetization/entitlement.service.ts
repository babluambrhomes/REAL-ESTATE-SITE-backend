import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import type { OwnerContext } from "./monetization.helper";
import { ListingStatus, SubscriptionStatus } from "../../generated/prisma/enums";

const toNum = (v: unknown, fallback = 0) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};



export const getActiveSubscription = async (owner: OwnerContext) => {
  const now = new Date();
  const where = owner.kind === "INDIVIDUAL"
    ? { sellerProfileId: owner.sellerProfileId, status: SubscriptionStatus.ACTIVE }
    : { organizationId: owner.organizationId, status: SubscriptionStatus.ACTIVE };
  return prisma.subscriptionPlanSubscribed.findFirst({
    where: {
      ...where,
      OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, plan: { select: { code: true, name: true, limits: true, features: true } } },
  });
};


export const getActiveAddOnGrants = async (owner: OwnerContext) => {
  const now = new Date();
  const where = owner.kind === "INDIVIDUAL"
    ? { sellerProfileId: owner.sellerProfileId, status: "ACTIVE" as const }
    : { organizationId: owner.organizationId, status: "ACTIVE" as const };
  return prisma.addOnSubscribed.findMany({
    where: { ...where, OR: [{ endDate: null }, { endDate: { gt: now } }] },
    select: {
      id: true, targetEntityId: true, remainingQuantity: true,
      addOnOption: { select: { quantity: true, addOn: { select: { category: true, code: true, config: true } } } },
    },
  });
};


export const resolveEntitlements = async (owner: OwnerContext) => {
  const [sub, addons] = await Promise.all([getActiveSubscription(owner), getActiveAddOnGrants(owner)]);
  const limits = (sub?.plan.limits && typeof sub.plan.limits === "object") ? (sub.plan.limits as Record<string, unknown>) : {};
  const baseListings = toNum(limits.propertyListings ?? limits.activeListings, 0);
  const extraListings = addons
    .filter((a) => a.addOnOption.addOn.category === "LISTING")
    .reduce((sum, a) => sum + Math.max(0, toNum(a.remainingQuantity ?? a.addOnOption.quantity ?? 0, 0)), 0);
  const baseLeads = toNum(limits.leadsPerProperty, 0);
  const extraLeads = addons.filter((a) => a.addOnOption.addOn.category === "LEADS").reduce((s, a) => s + Math.max(0, toNum(a.remainingQuantity ?? a.addOnOption.quantity ?? 0, 0)), 0);
  const baseTeam = toNum(limits.teamMembers, 0);
  const extraTeam = addons.filter((a) => a.addOnOption.addOn.category === "TEAM").reduce((s, a) => s + Math.max(0, toNum(a.remainingQuantity ?? a.addOnOption.quantity ?? 0, 0)), 0);
  return {
    plan: sub?.plan ?? null,
    limits: {
      propertyListings: baseListings + extraListings,
      leadsPerProperty: baseLeads + extraLeads,
      teamMembers: baseTeam + extraTeam,
    },
    features: sub?.plan.features ?? [],
    activeAddOns: addons,
  };
};


export const assertCanCreateProperty = async (owner: OwnerContext) => {
  const ent = await resolveEntitlements(owner);
  const max = ent.limits.propertyListings;
  if (max <= 0) throw new ApiError(403, "No active plan/listing quota. Please subscribe or buy an add-on.");

  const where = owner.kind === "INDIVIDUAL"
    ? { userId: (await prisma.sellerProfile.findUnique({ where: { id: owner.sellerProfileId! }, select: { userId: true } }))?.userId ?? "__none__", organizationId: null, listingStatus: { not: ListingStatus.DELETED } }
    : { organizationId: owner.organizationId, listingStatus: { not: ListingStatus.DELETED } };
  if (owner.kind === "INDIVIDUAL" && (where as any).userId === "__none__") throw new ApiError(404, "Seller profile not found");
  const count = await prisma.property.count({ where: where as any });
  if (count >= max) throw new ApiError(403, `Listing limit reached (${count}/${max}). Upgrade plan or buy extra listings.`);
  return ent;
};


export const assertCanPublishProperty = async (owner: OwnerContext) => {
  const ent = await resolveEntitlements(owner);
  const max = ent.limits.propertyListings;
  if (max <= 0) throw new ApiError(403, "No active plan/listing quota.");
  const where = owner.kind === "INDIVIDUAL"
    ? { userId: (await prisma.sellerProfile.findUnique({ where: { id: owner.sellerProfileId! }, select: { userId: true } }))?.userId ?? "__none__", organizationId: null, listingStatus: { in: [ListingStatus.PUBLISHED] } }
    : { organizationId: owner.organizationId, listingStatus: { in: [ListingStatus.PUBLISHED] } };
  if (owner.kind === "INDIVIDUAL" && (where as any).userId === "__none__") throw new ApiError(404, "Seller profile not found");
  const published = await prisma.property.count({ where: where as any });
  if (published >= max) throw new ApiError(403, `Published listing limit reached (${published}/${max}).`);
  return ent;
};



