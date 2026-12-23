import { Router } from "express";
import { protect, requirePermission, validate } from "../../../middlewares";
import { PermissionScope } from "../../../generated/prisma/enums";
import { createSubscriptionPlanSchema, updateSubscriptionPlanSchema } from "./subscriptionPlan.validation";
import * as c from "./subscriptionPlan.controller";

const router = Router();

router.get("/admin/all", protect, requirePermission(PermissionScope.PLATFORM, "subscription:read"), c.adminListPlans);
router.get("/admin/:id", protect, requirePermission(PermissionScope.PLATFORM, "subscription:read"), c.adminGetPlan);
router.post("/", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), validate(createSubscriptionPlanSchema), c.adminCreatePlan);
router.patch("/:id", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), validate(updateSubscriptionPlanSchema), c.adminUpdatePlan);
router.delete("/:id", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), c.adminDeletePlan);

router.get("/", c.listPublicPlans);
router.get("/:id", c.getPublicPlan);

export default router;
