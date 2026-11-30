import { Router } from "express";
import {
  createOrganization,
  listMyOrganizations,
  getOrganization,
  updateOrganization,
} from "./profile.controller";
import {
  protect,
  validate,
  checkOrgMembership,
  requirePermission,
} from "../../../middlewares";
import { PermissionScope } from "../../../generated/prisma/enums";
import {
  createOrganizationSchema,
  updateOrganizationSchema,
} from "./profile.validation";

const router = Router();

router.get("/", protect, listMyOrganizations);
router.post("/", protect, validate(createOrganizationSchema), createOrganization);

router.get("/:orgId", protect, checkOrgMembership, getOrganization);

router.patch(
  "/:orgId",
  protect,
  checkOrgMembership,
  requirePermission(PermissionScope.ORGANIZATION, "organization:update"),
  validate(updateOrganizationSchema),
  updateOrganization
);

export default router;
