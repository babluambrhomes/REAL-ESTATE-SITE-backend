import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import {
  withUniqueRetry,
  generateReferenceCode,
  generateSlug,
  ensureCategory,
  assertCanCreateOrganization,
  withVideoUrls,
} from "../../../helpers";
import {
  SYSTEM_ORG_ROLES,
  OWNER_ROLE_NAME,
} from "../../../seed/permissions.catalog";
import type { Prisma } from "../../../generated/prisma/client";
import {
  SellerType,
  SellerStatus,
  MemberScope,
  MemberStatus,
  RoleScope,
} from "../../../generated/prisma/enums";
import {
  CreateOrganizationInput,
  UpdateOrganizationInput,
} from "./profile.validation";
import { loadOrgPermissionIndex } from "../shared/organization.permissions";
import { orgSelect, roleSelect } from "../shared/organization.select";

const createSystemRoles = async (
  tx: Prisma.TransactionClient,
  organizationId: string,
  createdByUserId: string,
  permissionIndex: Map<string, { id: string }>
): Promise<Map<string, string>> => {
  const roleIds = new Map<string, string>();

  for (const [roleName, bundle] of Object.entries(SYSTEM_ORG_ROLES)) {
    const permissionIds = new Set<string>();
    const missing: string[] = [];

    for (const p of bundle.permissions) {
      const key = `${p.resource}:${p.action}`;
      const match = permissionIndex.get(key);
      if (match) permissionIds.add(match.id);
      else missing.push(key);
    }

    if (missing.length > 0) {
      throw new ApiError(
        503,
        `Cannot create roles: ${missing.length} permission(s) are missing from the database (${missing
          .slice(0, 3)
          .join(", ")}${missing.length > 3 ? ", ..." : ""}). Run the RBAC seed first: npm run prisma:seed`
      );
    }

    const role = await tx.role.create({
      data: {
        scope: RoleScope.ORGANIZATION,
        contextId: organizationId,
        roleName,
        description: bundle.description,
        isSystemRole: true,
        isDefault: false,
        createdBy: createdByUserId,
      },
      select: { id: true },
    });

    await tx.rolePermission.createMany({
      data: [...permissionIds].map((permissionId) => ({
        roleId: role.id,
        permissionId,
      })),
      skipDuplicates: true,
    });

    roleIds.set(roleName, role.id);
  }

  return roleIds;
};

const splitOrgFields = (data: UpdateOrganizationInput) => {
  const {
    name,
    reraNumber,
    categoryId,
    description,
    website,
    registrationNumber,
    gstNumber,
    panNumber,
    yearEstablished,
    employeeCount,
    ...profileFields
  } = data;

  return {
    organization: {
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(website !== undefined ? { website } : {}),
      ...(registrationNumber !== undefined ? { registrationNumber } : {}),
      ...(gstNumber !== undefined ? { gstNumber } : {}),
      ...(panNumber !== undefined ? { panNumber } : {}),
      ...(yearEstablished !== undefined ? { yearEstablished } : {}),
      ...(employeeCount !== undefined ? { employeeCount } : {}),
    },
    profile: {
      ...profileFields,
      ...(reraNumber !== undefined ? { reraNumber } : {}),
      ...(categoryId !== undefined ? { categoryId } : {}),
    },
  };
};

const createOrganization = async (
  userId: string,
  data: CreateOrganizationInput
) => {
  await assertCanCreateOrganization(userId);

  await ensureCategory(data.categoryId);

  const permissionIndex = await loadOrgPermissionIndex();

  const { reraNumber, categoryId, ...rest } = data;
  const { organization: orgFields, profile } = splitOrgFields(rest);

  return withUniqueRetry(() =>
    prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          ...orgFields,
          name: data.name,
          createdBy: userId,
        },
        select: { id: true, name: true },
      });

      const roleIds = await createSystemRoles(
        tx,
        org.id,
        userId,
        permissionIndex
      );

      const ownerRoleId = roleIds.get(OWNER_ROLE_NAME);
      if (!ownerRoleId) {
        throw new ApiError(500, "Owner role could not be created");
      }

      await tx.member.create({
        data: {
          scope: MemberScope.ORGANIZATION,
          contextId: org.id,
          userId,
          roleId: ownerRoleId,
          status: MemberStatus.ACTIVE,
        },
      });

      const sellerProfile = await tx.sellerProfile.create({
        data: {
          userId: null,
          organizationId: org.id,
          sellerType: SellerType.ORGANIZATION,
          referenceCode: generateReferenceCode(),
          slug: generateSlug(data.name),
          sellerStatus: SellerStatus.ACTIVE,
          categoryId,
          ...(reraNumber ? { reraNumber } : {}),
          ...profile,
        },
        select: { id: true, slug: true, referenceCode: true },
      });

      return {
        ...org,
        roles: await tx.role.findMany({
          where: { scope: RoleScope.ORGANIZATION, contextId: org.id },
          select: {
            ...roleSelect,
            _count: { select: { rolePermissions: true, members: true } },
          },
          orderBy: { roleName: "asc" },
        }),
        sellerProfile,
        videoUploads: [],
        membership: {
          roleId: ownerRoleId,
          roleName: OWNER_ROLE_NAME,
        },
      };
    })
  );
};

const listMyOrganizations = async (userId: string) => {
  const memberships = await prisma.member.findMany({
    where: {
      userId,
      scope: MemberScope.ORGANIZATION,
      status: MemberStatus.ACTIVE,
      contextId: { not: null },
    },
    select: {
      id: true,
      contextId: true,
      joinedAt: true,
      organization: { select: orgSelect },
      role: { select: { id: true, roleName: true } },
    },
    orderBy: { joinedAt: "desc" },
  });

  return memberships.flatMap((m) =>
    m.organization && m.contextId !== null
      ? [
          {
            ...withVideoUrls(m.organization),
            membership: { id: m.id, role: m.role },
          },
        ]
      : []
  );
};

const getOrganization = async (orgId: string, userId: string) => {
  const membership = await prisma.member.findFirst({
    where: {
      userId,
      scope: MemberScope.ORGANIZATION,
      contextId: orgId,
      status: MemberStatus.ACTIVE,
    },
    select: { role: { select: roleSelect } },
  });

  if (!membership) {
    throw new ApiError(403, "You are not an active member of this organization");
  }

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      ...orgSelect,
      roles: {
        where: { scope: RoleScope.ORGANIZATION },
        select: { ...roleSelect, _count: { select: { members: true } } },
        orderBy: { roleName: "asc" },
      },
    },
  });

  if (!org) {
    throw new ApiError(404, "Organization not found");
  }

  return withVideoUrls({ ...org, callerRole: membership.role });
};

const updateOrganization = async (
  orgId: string,
  data: UpdateOrganizationInput,
  actorUserId: string
) => {
  const { organization: orgFields, profile } = splitOrgFields(data);

  await ensureCategory(data.categoryId);

  const existing = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { id: true, sellerProfile: { select: { id: true } } },
  });

  if (!existing) {
    throw new ApiError(404, "Organization not found");
  }

  if (!existing.sellerProfile) {
    throw new ApiError(
      409,
      "This organization has no public seller profile. Contact support — it should have been created with the organization."
    );
  }

  await prisma.$transaction(async (tx) => {
    if (Object.keys(orgFields).length > 0) {
      await tx.organization.update({ where: { id: orgId }, data: orgFields });
    }

    if (Object.keys(profile).length > 0) {
      await tx.sellerProfile.update({
        where: { id: existing.sellerProfile!.id },
        data: profile,
      });
    }
  });

  return getOrganization(orgId, actorUserId);
};

export {
  createOrganization,
  listMyOrganizations,
  getOrganization,
  updateOrganization,
};
