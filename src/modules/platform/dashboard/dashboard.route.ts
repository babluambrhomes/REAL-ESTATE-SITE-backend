import { Router } from "express";
import { protect, requirePermission } from "../../../middlewares";
import { PermissionScope } from "../../../generated/prisma/enums";
import { getSummary } from "./dashboard.controller";

const router = Router();

router.get(
  "/dashboard/summary",
  protect,
  requirePermission(PermissionScope.PLATFORM, "dashboard:read"),
  getSummary
);

export default router;
