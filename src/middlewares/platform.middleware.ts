import { Response, NextFunction } from "express";
import prisma from "../config/prisma";
import { ApiError } from "../utils";
import { AuthRequest } from "../types";
import { MemberScope, MemberStatus } from "../generated/prisma/enums";
import { PLATFORM_ROLE_NAME } from "../seed/permissions.catalog";

const checkPlatformOwner = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new ApiError(401, "Not authenticated");
    }

    const membership = await prisma.member.findFirst({
      where: {
        userId: req.user.id,
        scope: MemberScope.PLATFORM,
        contextId: null,
        status: MemberStatus.ACTIVE,
        role: { roleName: PLATFORM_ROLE_NAME },
      },
      select: { id: true },
    });

    if (!membership) {
      throw new ApiError(403, "Only the platform owner can perform this action");
    }

    next();
  } catch (error) {
    next(error);
  }
};

export { checkPlatformOwner };
