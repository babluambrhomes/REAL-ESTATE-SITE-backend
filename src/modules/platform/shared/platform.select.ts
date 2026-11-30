import type { Prisma } from "../../../generated/prisma/client";
import { PLATFORM_ROLE_NAME } from "../../../seed/permissions.catalog";

const permissionSelect = {
  resource: true,
  action: true,
  displayName: true,
} as const;

const roleSelect = {
  id: true,
  roleName: true,
  isSystemRole: true,
  rolePermissions: {
    select: { permission: { select: permissionSelect } },
  },
} as const;

const memberSelect = {
  id: true,
  status: true,
  joinedAt: true,
  userId: true,
  user: {
    select: {
      email: true,
      phone: true,
      status: true,
      person: { select: { firstName: true, lastName: true, avatarUrl: true } },
    },
  },
  role: { select: roleSelect },
} as const;

const invitationSelect = {
  id: true,
  email: true,
  phone: true,
  status: true,
  expiresAt: true,
  createdAt: true,
  role: { select: roleSelect },
  invitedByUser: {
    select: {
      email: true,
      person: { select: { firstName: true, lastName: true } },
    },
  },
} as const;

type RoleWithPermissions = Prisma.RoleGetPayload<{ select: typeof roleSelect }>;
type MemberWithRole = Prisma.MemberGetPayload<{ select: typeof memberSelect }>;

const presentPermissions = (role: RoleWithPermissions) =>
  role.rolePermissions
    .map((rp) => ({
      key: `${rp.permission.resource}:${rp.permission.action}`,
      displayName: rp.permission.displayName,
    }))
    .sort((a, b) => a.key.localeCompare(b.key));

const presentMember = (member: MemberWithRole) => ({
  id: member.id,
  status: member.status,
  joinedAt: member.joinedAt,
  userId: member.userId,
  email: member.user.email,
  phone: member.user.phone,
  userStatus: member.user.status,
  person: member.user.person,
  isOwner: member.role.roleName === PLATFORM_ROLE_NAME,
  permissions: presentPermissions(member.role),
});

export {
  permissionSelect,
  roleSelect,
  memberSelect,
  invitationSelect,
  presentPermissions,
  presentMember,
};
export type { RoleWithPermissions, MemberWithRole };
