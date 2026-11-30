import { ApiError } from "../../../utils";
import type { AuthRequest } from "../../../types";

const requireUserId = (req: AuthRequest): string => {
  const userId = req.user?.id;
  if (!userId) {
    throw new ApiError(401, "Not authenticated");
  }
  return userId;
};

const requireOrgParam = (req: AuthRequest): string => String(req.params.orgId);

export { requireUserId, requireOrgParam };
