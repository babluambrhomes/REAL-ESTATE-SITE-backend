import prisma from "../../config/prisma";
import { SubscriptionStatus } from "../../generated/prisma/enums";

export const syncMonetizationExpiry = async () => {
  const now = new Date();

  const [expiredSubs, canceledDue, expiredAddOns, consumedAddOns] = await Promise.all([
    prisma.subscriptionPlanSubscribed.updateMany({
      where: { status: SubscriptionStatus.ACTIVE, currentPeriodEnd: { lt: now }, cancelAtPeriodEnd: false },
      data: { status: SubscriptionStatus.EXPIRED, endedAt: now, autoRenew: false },
    }),
    prisma.subscriptionPlanSubscribed.updateMany({
      where: { status: SubscriptionStatus.ACTIVE, currentPeriodEnd: { lt: now }, cancelAtPeriodEnd: true },
      data: { status: SubscriptionStatus.CANCELED, endedAt: now, canceledAt: now, autoRenew: false },
    }),
    prisma.addOnSubscribed.updateMany({
      where: { status: "ACTIVE", endDate: { lt: now } },
      data: { status: "EXPIRED" },
    }),
    prisma.addOnSubscribed.updateMany({
      where: { status: "ACTIVE", remainingQuantity: { lte: 0 }, totalQuantity: { not: null } },
      data: { status: "CONSUMED" },
    }),
  ]);

  return {
    expiredSubs: expiredSubs.count,
    canceledDue: canceledDue.count,
    expiredAddOns: expiredAddOns.count,
    consumedAddOns: consumedAddOns.count,
  };
};
