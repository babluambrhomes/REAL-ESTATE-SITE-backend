import prisma from "../../../config/prisma";
import {
  InvitationStatus,
  InvitationType,
  ListingStatus,
  MemberScope,
  MemberStatus,
  OrganizationStatus,
  SellerType,
  VerificationStatus,
} from "../../../generated/prisma/enums";
import type { AuthUser } from "../../../types";
import { getPlatformOrThrow } from "../../../helpers";

const getSummary = async (user: AuthUser) => {
  const platform = await getPlatformOrThrow();
  const [
    organizationsTotal,
    activeOrganizations,
    individualSellers,
    propertiesTotal,
    publishedProperties,
    usersTotal,
    activePlatformMembers,
    pendingPlatformInvitations,
    pendingOrganizationKyc,
    pendingIndividualKyc,
  ] = await Promise.all([
    prisma.organization.count(),
    prisma.organization.count({ where: { status: OrganizationStatus.ACTIVE } }),
    prisma.sellerProfile.count({ where: { sellerType: SellerType.INDIVIDUAL } }),
    prisma.property.count(),
    prisma.property.count({ where: { listingStatus: ListingStatus.PUBLISHED } }),
    prisma.user.count(),
    prisma.member.count({
      where: {
        scope: MemberScope.PLATFORM,
        contextId: null,
        status: MemberStatus.ACTIVE,
      },
    }),
    prisma.invitation.count({
      where: {
        invitationType: InvitationType.PLATFORM_STAFF,
        status: InvitationStatus.PENDING,
      },
    }),
    prisma.organization.count({
      where: { verificationStatus: VerificationStatus.PENDING },
    }),
    prisma.sellerProfile.count({
      where: {
        sellerType: SellerType.INDIVIDUAL,
        verificationStatus: VerificationStatus.PENDING,
      },
    }),
  ]);

  return {
    workspace: {
      id: platform.id,
      type: "PLATFORM",
      name: platform.name,
    },
    account: {
      status: user.status,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneVerified,
    },
    metrics: {
      organizations: {
        total: organizationsTotal,
        active: activeOrganizations,
      },
      sellers: {
        individual: individualSellers,
      },
      properties: {
        total: propertiesTotal,
        published: publishedProperties,
      },
      users: {
        total: usersTotal,
      },
      team: {
        activeMembers: activePlatformMembers,
        pendingInvitations: pendingPlatformInvitations,
      },
    },
    verification: {
      pendingOrganizations: pendingOrganizationKyc,
      pendingIndividuals: pendingIndividualKyc,
    },
  };
};

export { getSummary };
