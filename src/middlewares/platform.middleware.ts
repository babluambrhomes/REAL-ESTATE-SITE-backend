import { Response, NextFunction } from "express";
import prisma from "../config/prisma";
import { ApiError } from "../utils";
import { AuthRequest } from "../types";
import { MemberScope, MemberStatus } from "../generated/prisma/enums";
import { getPlatformOrThrow } from "../helpers/platform.helper";

const checkPlatformOwner = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new ApiError(401, "Not authenticated");
    }

    const platform = await getPlatformOrThrow();
    if (platform.ownerId !== req.user.id) {
      throw new ApiError(403, "Only the platform owner can perform this action");
    }

    const membership = await prisma.member.findFirst({
      where: {
        userId: req.user.id,
        scope: MemberScope.PLATFORM,
        contextId: null,
        status: MemberStatus.ACTIVE,
      },
      select: { id: true },
    });

    if (!membership) {
      throw new ApiError(403, "The platform owner membership is not active");
    }

    next();
  } catch (error) {
    next(error);
  }
};

export { checkPlatformOwner };
