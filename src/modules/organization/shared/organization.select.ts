import type { Prisma } from "../../../generated/prisma/client";
import { readyVideoRelationSelect } from "../../../helpers";

const roleSelect = {
  id: true,
  roleName: true,
  description: true,
  isSystemRole: true,
  isDefault: true,
} as const;

const orgSelect = {
  id: true,
  name: true,
  description: true,
  website: true,
  registrationNumber: true,
  gstNumber: true,
  panNumber: true,
  yearEstablished: true,
  employeeCount: true,
  verificationStatus: true,
  verifiedAt: true,
  status: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
  videoUploads: readyVideoRelationSelect,
  sellerProfile: {
    select: {
      id: true,
      slug: true,
      referenceCode: true,
      verificationStatus: true,
      sellerStatus: true,
      categoryId: true,
    },
  },
} as const;

const roleDetailsSelect = {
  ...roleSelect,
  _count: { select: { members: true, rolePermissions: true } },
  rolePermissions: {
    select: {
      permission: {
        select: { resource: true, action: true, displayName: true },
      },
    },
  },
} as const;

type RoleDetails = Prisma.RoleGetPayload<{ select: typeof roleDetailsSelect }>;

const presentRole = (role: RoleDetails) => ({
  id: role.id,
  roleName: role.roleName,
  description: role.description,
  isSystemRole: role.isSystemRole,
  isDefault: role.isDefault,
  memberCount: role._count.members,
  permissionCount: role._count.rolePermissions,
  permissions: role.rolePermissions.map((rp) => ({
    key: `${rp.permission.resource}:${rp.permission.action}`,
    displayName: rp.permission.displayName,
  })),
});

export { roleSelect, orgSelect, roleDetailsSelect, presentRole };
export type { RoleDetails };
