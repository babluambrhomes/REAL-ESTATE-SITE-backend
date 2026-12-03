import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { getPlatformId } from "../../../helpers";
import { PermissionScope, RoleScope } from "../../../generated/prisma/enums";
import {
  OWNER_ONLY_PLATFORM_PERMISSION_KEYS,
  PLATFORM_PERMISSION_KEYS,
} from "../../../seed/permissions.catalog";

const assertAssignablePermissions = (keys: string[]): void => {
  for (const key of new Set(keys)) {
    if (!PLATFORM_PERMISSION_KEYS.has(key)) {
      throw new ApiError(400, `Unknown platform permission "${key}"`);
    }
    if (OWNER_ONLY_PLATFORM_PERMISSION_KEYS.has(key)) {
      throw new ApiError(403, `"${key}" is reserved for the platform owner`);
    }
  }
};

const resolvePermissionIds = async (keys: string[]): Promise<string[]> => {
  const uniqueKeys = Array.from(new Set(keys));
  const clauses = uniqueKeys.map((key) => {
    const [resource, action] = key.split(":");
    return { resource, action };
  });

  const permissions = await prisma.permission.findMany({
    where: {
      scope: PermissionScope.PLATFORM,
      OR: clauses,
    },
    select: { id: true, resource: true, action: true },
  });

  const index = new Map<string, string>(
    permissions.map((p) => [`${p.resource}:${p.action}`, p.id])
  );
  const missing = uniqueKeys.filter((key) => !index.has(key));

  if (missing.length > 0) {
    throw new ApiError(
      503,
      `Permissions missing from database (${missing.join(", ")}). Run npm run prisma:seed`
    );
  }

  return uniqueKeys.map((key) => index.get(key)!);
};

const privateRoleName = (email: string): string =>
  `employee:${email.trim().toLowerCase()}`;

const syncPrivateRolePermissions = async (
  roleId: string,
  keys: string[],
  description: string
): Promise<void> => {
  const permissionIds = await resolvePermissionIds(keys);

  await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { roleId } });
    await tx.rolePermission.createMany({
      data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
    });
    await tx.role.update({
      where: { id: roleId },
      data: { description },
    });
  });
};

const ensurePrivateRole = async (
  email: string,
  keys: string[],
  actorUserId: string
) => {
  assertAssignablePermissions(keys);

  const platformId = await getPlatformId();
  const roleName = privateRoleName(email);
  const where = {
    scope: RoleScope.PLATFORM,
    contextId: null,
    roleName,
  };

  let role = await prisma.role.findFirst({
    where,
    select: { id: true, roleName: true, isSystemRole: true },
  });

  if (role?.isSystemRole) {
    throw new ApiError(409, "This permission packet name is reserved");
  }

  if (!role) {
    try {
      role = await prisma.role.create({
        data: {
          ...where,
          platformId,
          description: `Platform employee permissions for ${email}`,
          isSystemRole: false,
          isDefault: false,
          createdBy: actorUserId,
        },
        select: { id: true, roleName: true, isSystemRole: true },
      });
    } catch (error) {
      role = await prisma.role.findFirst({
        where,
        select: { id: true, roleName: true, isSystemRole: true },
      });
      if (!role) throw error;
    }
  }

  await syncPrivateRolePermissions(
    role.id,
    keys,
    `Platform employee permissions for ${email}`
  );

  return role;
};

export {
  assertAssignablePermissions,
  resolvePermissionIds,
  privateRoleName,
  syncPrivateRolePermissions,
  ensurePrivateRole,
};
