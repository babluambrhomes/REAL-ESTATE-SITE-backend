import { Router } from "express";
import {
  acceptInvitation,
  cancelInvitation,
  inviteEmployee,
  listInvitations,
  listMembers,
  listMyInvitations,
  removeMember,
  updateEmployeePermissions,
  updateMemberStatus,
} from "./member.controller";
import {
  protect,
  validate,
  parseQuery,
  checkPlatformOwner,
  requirePermission,
} from "../../../middlewares";
import { PermissionScope } from "../../../generated/prisma/enums";
import {
  acceptPlatformInvitationSchema,
  invitePlatformEmployeeSchema,
  listPlatformMembersQuerySchema,
  updateEmployeePermissionsSchema,
  updatePlatformMemberStatusSchema,
} from "./member.validation";

const router = Router();

const canReadMembers = requirePermission(PermissionScope.PLATFORM, "member:read");
const canReadInvitations = requirePermission(PermissionScope.PLATFORM, "invitation:read");
const canManageInvitations = requirePermission(PermissionScope.PLATFORM, "invitation:manage");
const canUpdateMembers = requirePermission(PermissionScope.PLATFORM, "member:update");
const canRemoveMembers = requirePermission(PermissionScope.PLATFORM, "member:remove");

router.get("/invitations/mine", protect, listMyInvitations);

router.post(
  "/invitations/accept",
  protect,
  validate(acceptPlatformInvitationSchema),
  acceptInvitation
);

router.get("/members", protect, canReadMembers, parseQuery(listPlatformMembersQuerySchema), listMembers);

router.patch(
  "/members/:memberId/permissions",
  protect,
  checkPlatformOwner,
  canUpdateMembers,
  validate(updateEmployeePermissionsSchema),
  updateEmployeePermissions
);

router.patch(
  "/members/:memberId/status",
  protect,
  checkPlatformOwner,
  canUpdateMembers,
  validate(updatePlatformMemberStatusSchema),
  updateMemberStatus
);

router.delete(
  "/members/:memberId",
  protect,
  checkPlatformOwner,
  canRemoveMembers,
  removeMember
);

router.post(
  "/invitations",
  protect,
  checkPlatformOwner,
  canManageInvitations,
  validate(invitePlatformEmployeeSchema),
  inviteEmployee
);

router.get(
  "/invitations",
  protect,
  checkPlatformOwner,
  canReadInvitations,
  listInvitations
);

router.delete(
  "/invitations/:invitationId",
  protect,
  checkPlatformOwner,
  canManageInvitations,
  cancelInvitation
);

export default router;
