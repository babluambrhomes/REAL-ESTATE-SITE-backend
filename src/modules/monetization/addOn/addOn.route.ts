import { Router } from "express";
import { protect, requirePermission, validate } from "../../../middlewares";
import { PermissionScope } from "../../../generated/prisma/enums";
import { createAddOnSchema, updateAddOnSchema, createAddOnOptionSchema, updateAddOnOptionSchema } from "./addOn.validation";
import * as c from "./addOn.controller";

const router = Router();

router.get("/admin/all", protect, requirePermission(PermissionScope.PLATFORM, "subscription:read"), c.adminListAddOns);
router.get("/admin/:id", protect, requirePermission(PermissionScope.PLATFORM, "subscription:read"), c.adminGetAddOn);
router.post("/", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), validate(createAddOnSchema), c.adminCreateAddOn);
router.patch("/:id", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), validate(updateAddOnSchema), c.adminUpdateAddOn);
router.delete("/:id", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), c.adminDeleteAddOn);

router.post("/:addOnId/options", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), validate(createAddOnOptionSchema), c.adminCreateOption);
router.patch("/:addOnId/options/:optionId", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), validate(updateAddOnOptionSchema), c.adminUpdateOption);
router.delete("/:addOnId/options/:optionId", protect, requirePermission(PermissionScope.PLATFORM, "subscription:manage"), c.adminDeleteOption);

router.get("/", c.listPublicAddOns);
router.get("/:id", c.getPublicAddOn);

export default router;
