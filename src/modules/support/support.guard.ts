import { Response, NextFunction } from "express";
import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import { AuthRequest } from "../../types";
import {
  MemberScope,
  MemberStatus,
  OrganizationStatus,
  SellerStatus,
  SellerType,
} from "../../generated/prisma/enums";
import { resolveRequestedOrgId } from "../../helpers";

const requireSupportRequester = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new ApiError(401, "Not authenticated");
    }

    const userId = req.user.id;
    const organizationId = resolveRequestedOrgId(req);

    if (organizationId) {
      const [membership, organization] = await Promise.all([
        prisma.member.findFirst({
          where: {
            userId,
            scope: MemberScope.ORGANIZATION,
            contextId: organizationId,
            status: MemberStatus.ACTIVE,
          },
          select: { id: true },
        }),
        prisma.organization.findUnique({
          where: { id: organizationId },
          select: {
            id: true,
            createdBy: true,
            status: true,
            sellerProfile: { select: { id: true, sellerStatus: true } },
          },
        }),
      ]);

      if (!organization) throw new ApiError(404, "Organization not found");
      if (!membership) throw new ApiError(403, "You are not an active member of this organization");
      if (organization.createdBy !== userId) {
        throw new ApiError(403, "Only the organization owner can create a support ticket");
      }
      if (organization.status !== OrganizationStatus.ACTIVE) {
        throw new ApiError(403, "This organization is not active");
      }
      if (!organization.sellerProfile) {
        throw new ApiError(409, "This organization has no seller profile");
      }
      if (
        organization.sellerProfile.sellerStatus === SellerStatus.DELETED ||
        organization.sellerProfile.sellerStatus === SellerStatus.SUSPENDED
      ) {
        throw new ApiError(403, "This organization's seller profile is not active");
      }

      req.organizationId = organization.id;
      req.sellerId = organization.sellerProfile.id;
      next();
      return;
    }

    const seller = await prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true, sellerType: true, sellerStatus: true },
    });

    if (!seller || seller.sellerType !== SellerType.INDIVIDUAL) {
      throw new ApiError(403, "Only individual sellers or organization owners can create support tickets");
    }
    if (
      seller.sellerStatus === SellerStatus.DELETED ||
      seller.sellerStatus === SellerStatus.SUSPENDED
    ) {
      throw new ApiError(403, "Your seller profile is not active");
    }

    req.sellerId = seller.id;
    req.organizationId = undefined;
    next();
  } catch (error) {
    next(error);
  }
};

export { requireSupportRequester };
