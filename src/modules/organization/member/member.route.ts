import { Router } from "express";
import {
  listMembers,
  listRoles,
  createRole,
  updateRole,
  deleteRole,
  updateMember,
  removeMember,
  inviteMember,
  listInvitations,
  cancelInvitation,
  acceptInvitation,
  listMyInvitations,
} from "./member.controller";
import {
  protect,
  validate,
  parseQuery,
  checkOrgMembership,
  checkOrgOwner,
  requirePermission,
} from "../../../middlewares";
import { PermissionScope } from "../../../generated/prisma/enums";
import {
  listMembersQuerySchema,
  updateMemberSchema,
  inviteMemberSchema,
  acceptInvitationSchema,
  createRoleSchema,
  updateRoleSchema,
} from "./member.validation";

const router = Router();

const orgMemberGuard = requirePermission(
  PermissionScope.ORGANIZATION,
  "member:read"
);
const orgInviteGuard = requirePermission(
  PermissionScope.ORGANIZATION,
  "member:invite"
);

router.get("/invitations/mine", protect, listMyInvitations);

router.post(
  "/invitations/accept",
  protect,
  validate(acceptInvitationSchema),
  acceptInvitation
);

router.get(
  "/:orgId/roles",
  protect,
  checkOrgMembership,
  requirePermission(PermissionScope.ORGANIZATION, "role:read"),
  listRoles
);

router.post(
  "/:orgId/roles",
  protect,
  checkOrgMembership,
  requirePermission(PermissionScope.ORGANIZATION, "role:manage"),
  validate(createRoleSchema),
  createRole
);

router.patch(
  "/:orgId/roles/:roleId",
  protect,
  checkOrgMembership,
  requirePermission(PermissionScope.ORGANIZATION, "role:manage"),
  validate(updateRoleSchema),
  updateRole
);

router.delete(
  "/:orgId/roles/:roleId",
  protect,
  checkOrgMembership,
  requirePermission(PermissionScope.ORGANIZATION, "role:manage"),
  deleteRole
);

router.get(
  "/:orgId/members",
  protect,
  checkOrgMembership,
  orgMemberGuard,
  parseQuery(listMembersQuerySchema),
  listMembers
);

router.patch(
  "/:orgId/members/:memberId",
  protect,
  checkOrgOwner,
  requirePermission(PermissionScope.ORGANIZATION, "member:update"),
  validate(updateMemberSchema),
  updateMember
);

router.delete(
  "/:orgId/members/:memberId",
  protect,
  checkOrgOwner,
  requirePermission(PermissionScope.ORGANIZATION, "member:remove"),
  removeMember
);

router.get(
  "/:orgId/invitations",
  protect,
  checkOrgOwner,
  orgInviteGuard,
  listInvitations
);

router.post(
  "/:orgId/invitations",
  protect,
  checkOrgOwner,
  orgInviteGuard,
  validate(inviteMemberSchema),
  inviteMember
);

router.delete(
  "/:orgId/invitations/:invitationId",
  protect,
  checkOrgOwner,
  orgInviteGuard,
  cancelInvitation
);

export default router;
