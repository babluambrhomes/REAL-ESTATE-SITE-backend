import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { MemberScope, RoleScope } from "../../../generated/prisma/enums";
import { OWNER_ROLE_NAME } from "../../../seed/permissions.catalog";
import { presentRole, roleDetailsSelect, roleSelect } from "./organization.select";

const resolveOrgRole = async (
  orgId: string,
  roleId?: string,
  roleName?: string
) => {
  const role = await prisma.role.findFirst({
    where: {
      scope: RoleScope.ORGANIZATION,
      contextId: orgId,
      ...(roleId ? { id: roleId } : { roleName }),
    },
    select: roleSelect,
  });

  if (!role) {
    throw new ApiError(400, "That role does not belong to this organization");
  }

  return role;
};

const loadOwnerMembership = async (orgId: string) => {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { createdBy: true },
  });

  if (!org) {
    throw new ApiError(404, "Organization not found");
  }

  const membership = await prisma.member.findFirst({
    where: {
      scope: MemberScope.ORGANIZATION,
      contextId: orgId,
      userId: org.createdBy,
    },
    select: { id: true, status: true },
  });

  return { ownerUserId: org.createdBy, ownerMembership: membership };
};

const getEditableOrgRole = async (orgId: string, roleId: string) => {
  const role = await prisma.role.findFirst({
    where: { id: roleId, scope: RoleScope.ORGANIZATION, contextId: orgId },
  });

  if (!role) throw new ApiError(404, "Role not found in this organization");
  if (role.isSystemRole) {
    throw new ApiError(403, "System roles cannot be modified");
  }

  return role;
};

const assertRoleNameAvailable = async (
  orgId: string,
  roleName: string,
  excludeRoleId?: string
): Promise<void> => {
  const existing = await prisma.role.findFirst({
    where: {
      scope: RoleScope.ORGANIZATION,
      contextId: orgId,
      roleName,
      ...(excludeRoleId ? { id: { not: excludeRoleId } } : {}),
    },
    select: { id: true },
  });

  if (existing) throw new ApiError(409, `Role "${roleName}" already exists`);
};

const getRoleDetails = async (roleId: string) => {
  const role = await prisma.role.findUnique({
    where: { id: roleId },
    select: roleDetailsSelect,
  });

  if (!role) throw new ApiError(404, "Role not found");
  return presentRole(role);
};

const resolveInviteRole = async (
  orgId: string,
  roleId?: string,
  roleName?: string
) => {
  if (!roleId && !roleName) {
    throw new ApiError(400, "Select a role for this invitation");
  }

  const role = await resolveOrgRole(orgId, roleId, roleName);
  if (role.roleName === OWNER_ROLE_NAME) {
    throw new ApiError(403, "The Owner role cannot be granted by invitation");
  }

  return role;
};

export {
  resolveOrgRole,
  loadOwnerMembership,
  getEditableOrgRole,
  assertRoleNameAvailable,
  getRoleDetails,
  resolveInviteRole,
};
