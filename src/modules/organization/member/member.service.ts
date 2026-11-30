import crypto from "crypto";
import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { getPaginationParams, buildPagination } from "../../../helpers";
import {
  MemberScope,
  MemberStatus,
  MemberStatus as MemberStatusEnum,
  OrganizationStatus,
  InvitationType,
  InvitationStatus,
  RoleScope,
} from "../../../generated/prisma/enums";
import type { Prisma } from "../../../generated/prisma/client";
import { OWNER_ROLE_NAME } from "../../../seed/permissions.catalog";
import {
  AcceptInvitationInput,
  CreateRoleInput,
  InviteMemberInput,
  ListMembersQueryInput,
  UpdateMemberInput,
  UpdateRoleInput,
} from "./member.validation";
import { presentRole, roleDetailsSelect, roleSelect } from "../shared/organization.select";
import { resolveRolePermissionIds } from "../shared/organization.permissions";
import {
  assertRoleNameAvailable,
  getEditableOrgRole,
  getRoleDetails,
  loadOwnerMembership,
  resolveInviteRole,
  resolveOrgRole,
} from "../shared/organization.access";

const DEFAULT_INVITE_TTL_HOURS = 72;

const listMembers = async (
  orgId: string,
  query: ListMembersQueryInput
) => {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const { skip, take, page: p, limit: l } = getPaginationParams({ page, limit });

  const where: Prisma.MemberWhereInput = {
    scope: MemberScope.ORGANIZATION,
    contextId: orgId,
    ...(query.status ? { status: query.status } : { status: { not: MemberStatus.REMOVED } }),
  };

  const [members, total] = await Promise.all([
    prisma.member.findMany({
      where,
      skip,
      take,
      orderBy: [{ joinedAt: "desc" }],
      select: {
        id: true,
        status: true,
        joinedAt: true,
        role: { select: roleSelect },
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            status: true,
            person: { select: { firstName: true, lastName: true, avatarUrl: true } },
          },
        },
      },
    }),
    prisma.member.count({ where }),
  ]);

  return { data: members, ...buildPagination(total, p, l) };
};

const listRoles = async (orgId: string) => {
  const roles = await prisma.role.findMany({
    where: { scope: RoleScope.ORGANIZATION, contextId: orgId },
    select: roleDetailsSelect,
    orderBy: { roleName: "asc" },
  });

  return roles.map(presentRole);
};

const createRole = async (
  orgId: string,
  userId: string,
  data: CreateRoleInput
) => {
  await assertRoleNameAvailable(orgId, data.roleName);
  const permissionIds = await resolveRolePermissionIds(data.permissions);

  const role = await prisma.role.create({
    data: {
      scope: RoleScope.ORGANIZATION,
      contextId: orgId,
      roleName: data.roleName,
      description: data.description,
      isSystemRole: false,
      isDefault: false,
      createdBy: userId,
      rolePermissions: {
        create: permissionIds.map((permissionId) => ({ permissionId })),
      },
    },
    select: { id: true },
  });

  return getRoleDetails(role.id);
};

const updateRole = async (
  orgId: string,
  roleId: string,
  data: UpdateRoleInput
) => {
  const role = await getEditableOrgRole(orgId, roleId);

  if (data.roleName) {
    await assertRoleNameAvailable(orgId, data.roleName, roleId);
  }

  const permissionIds = data.permissions
    ? await resolveRolePermissionIds(data.permissions)
    : null;

  await prisma.$transaction(async (tx) => {
    await tx.role.update({
      where: { id: roleId },
      data: {
        ...(data.roleName ? { roleName: data.roleName } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
      },
    });

    if (permissionIds) {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      await tx.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
      });
    }
  });

  return getRoleDetails(role.id);
};

const deleteRole = async (orgId: string, roleId: string) => {
  const role = await getEditableOrgRole(orgId, roleId);

  const [members, invitations] = await Promise.all([
    prisma.member.count({ where: { roleId } }),
    prisma.invitation.count({ where: { roleId } }),
  ]);

  if (members > 0 || invitations > 0) {
    throw new ApiError(
      409,
      `Role is still in use by ${members} member(s) and ${invitations} invitation(s)`
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { roleId } });
    await tx.role.delete({ where: { id: roleId } });
  });

  return { id: role.id, roleName: role.roleName };
};

const updateMember = async (
  orgId: string,
  memberId: string,
  actorUserId: string,
  data: UpdateMemberInput
) => {
  const { ownerUserId } = await loadOwnerMembership(orgId);

  const member = await prisma.member.findFirst({
    where: {
      id: memberId,
      scope: MemberScope.ORGANIZATION,
      contextId: orgId,
    },
    select: { id: true, userId: true, status: true, role: { select: roleSelect } },
  });

  if (!member) {
    throw new ApiError(404, "Member not found in this organization");
  }

  if (member.userId === ownerUserId) {
    throw new ApiError(
      403,
      "The organization owner's role cannot be changed"
    );
  }

  if (member.userId === actorUserId) {
    throw new ApiError(403, "You cannot change your own role");
  }

  const role = data.roleId
    ? await resolveOrgRole(orgId, data.roleId)
    : undefined;

  if (role?.roleName === OWNER_ROLE_NAME) {
    throw new ApiError(
      403,
      "The Owner role cannot be assigned. Organization ownership is not transferable."
    );
  }

  const updated = await prisma.member.update({
    where: { id: member.id },
    data: {
      ...(role ? { roleId: role.id } : {}),
      ...(data.status ? { status: data.status } : {}),
    },
    select: {
      id: true,
      status: true,
      joinedAt: true,
      role: { select: roleSelect },
      user: {
        select: {
          id: true,
          email: true,
          phone: true,
          status: true,
          person: { select: { firstName: true, lastName: true, avatarUrl: true } },
        },
      },
    },
  });

  return updated;
};

const removeMember = async (
  orgId: string,
  memberId: string,
  actorUserId: string
) => {
  const { ownerUserId } = await loadOwnerMembership(orgId);

  const member = await prisma.member.findFirst({
    where: {
      id: memberId,
      scope: MemberScope.ORGANIZATION,
      contextId: orgId,
    },
    select: { id: true, userId: true },
  });

  if (!member) {
    throw new ApiError(404, "Member not found in this organization");
  }

  if (member.userId === ownerUserId) {
    throw new ApiError(403, "The organization owner cannot be removed");
  }

  if (member.userId === actorUserId) {
    throw new ApiError(403, "You cannot remove yourself");
  }

  await prisma.member.update({
    where: { id: member.id },
    data: { status: MemberStatusEnum.REMOVED },
  });

  return { removed: true, memberId: member.id };
};

const inviteMember = async (
  orgId: string,
  invitedByUserId: string,
  data: InviteMemberInput
) => {
  const role = await resolveInviteRole(orgId, data.roleId, data.roleName);

  const existingUser = await prisma.user.findUnique({
    where: { email: data.email },
    select: {
      id: true,
      email: true,
      person: { select: { firstName: true, lastName: true } },
    },
  });

  if (existingUser) {
    const existingMember = await prisma.member.findFirst({
      where: {
        scope: MemberScope.ORGANIZATION,
        contextId: orgId,
        userId: existingUser.id,
      },
      select: { id: true, status: true },
    });

    if (existingMember && existingMember.status !== MemberStatus.REMOVED) {
      throw new ApiError(
        409,
        `${existingUser.email} is already a member of this organization`
      );
    }
  }

  await prisma.invitation.updateMany({
    where: {
      organizationId: orgId,
      email: data.email,
      status: InvitationStatus.PENDING,
    },
    data: { status: InvitationStatus.CANCELLED },
  });

  const ttlHours = data.expiresInHours ?? DEFAULT_INVITE_TTL_HOURS;
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  const invitation = await prisma.invitation.create({
    data: {
      invitationType: InvitationType.ORGANIZATION_MEMBER,
      email: data.email,
      phone: data.phone,
      token: crypto.randomBytes(32).toString("hex"),
      invitedBy: invitedByUserId,
      organizationId: orgId,
      roleId: role.id,
      status: InvitationStatus.PENDING,
      expiresAt,
    },
    select: {
      id: true,
      token: true,
      email: true,
      status: true,
      expiresAt: true,
      createdAt: true,
      role: { select: roleSelect },
      organization: { select: { id: true, name: true } },
    },
  });

  return {
    ...invitation,
    inviteLink: `/api/v1/organizations/invitations/accept?token=${invitation.token}`,
    isExistingUser: Boolean(existingUser),
  };
};

const listInvitations = async (orgId: string) => {
  return prisma.invitation.findMany({
    where: {
      organizationId: orgId,
      invitationType: InvitationType.ORGANIZATION_MEMBER,
      status: { not: InvitationStatus.CANCELLED },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      phone: true,
      status: true,
      expiresAt: true,
      acceptedAt: true,
      createdAt: true,
      role: { select: roleSelect },
      acceptedByUser: {
        select: {
          id: true,
          email: true,
          person: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
};

const cancelInvitation = async (orgId: string, invitationId: string) => {
  const invitation = await prisma.invitation.findFirst({
    where: { id: invitationId, organizationId: orgId },
    select: { id: true, status: true },
  });

  if (!invitation) {
    throw new ApiError(404, "Invitation not found");
  }

  if (invitation.status !== InvitationStatus.PENDING) {
    throw new ApiError(
      409,
      `This invitation is already ${invitation.status.toLowerCase()}`
    );
  }

  await prisma.invitation.update({
    where: { id: invitation.id },
    data: { status: InvitationStatus.CANCELLED },
  });

  return { cancelled: true, invitationId: invitation.id };
};

const acceptInvitation = async (token: string, userId: string) => {
  const invitation = await prisma.invitation.findUnique({
    where: { token },
    select: {
      id: true,
      email: true,
      status: true,
      expiresAt: true,
      organizationId: true,
      roleId: true,
      invitationType: true,
      acceptedBy: true,
      organization: { select: { id: true, name: true, status: true } },
      role: { select: roleSelect },
    },
  });

  if (!invitation) {
    throw new ApiError(404, "This invitation is not valid");
  }

  if (invitation.invitationType !== InvitationType.ORGANIZATION_MEMBER) {
    throw new ApiError(400, "This is not an organization invitation");
  }

  if (invitation.status === InvitationStatus.ACCEPTED) {
    throw new ApiError(409, "This invitation has already been accepted");
  }

  if (invitation.status !== InvitationStatus.PENDING) {
    throw new ApiError(
      409,
      `This invitation is ${invitation.status.toLowerCase()} and can no longer be accepted`
    );
  }

  if (invitation.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(410, "This invitation has expired. Ask for a new one.");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (!user.email || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    throw new ApiError(
      403,
      `This invitation was sent to ${invitation.email}. Sign in with that email address to accept it.`
    );
  }

  if (!invitation.organizationId || !invitation.organization) {
    throw new ApiError(409, "This invitation is not linked to an organization");
  }

  if (invitation.organization.status !== OrganizationStatus.ACTIVE) {
    throw new ApiError(
      403,
      "This organization is not active and cannot accept new members"
    );
  }

  const alreadyMember = await prisma.member.findFirst({
    where: {
      scope: MemberScope.ORGANIZATION,
      contextId: invitation.organizationId,
      userId,
    },
    select: { id: true, status: true },
  });

  if (alreadyMember && alreadyMember.status !== MemberStatus.REMOVED) {
    throw new ApiError(
      409,
      "You are already a member of this organization"
    );
  }

  return prisma.$transaction(async (tx) => {
    if (alreadyMember) {
      await tx.member.update({
        where: { id: alreadyMember.id },
        data: { roleId: invitation.roleId, status: MemberStatus.ACTIVE },
      });
    } else {
      await tx.member.create({
        data: {
          scope: MemberScope.ORGANIZATION,
          contextId: invitation.organizationId,
          userId,
          roleId: invitation.roleId,
          status: MemberStatus.ACTIVE,
        },
      });
    }

    await tx.invitation.update({
      where: { id: invitation.id },
      data: {
        status: InvitationStatus.ACCEPTED,
        acceptedBy: userId,
        acceptedAt: new Date(),
      },
    });

    return {
      organization: invitation.organization,
      role: invitation.role,
      membership: { status: MemberStatus.ACTIVE },
    };
  });
};

const listMyInvitations = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  if (!user?.email) {
    return [];
  }

  return prisma.invitation.findMany({
    where: {
      email: user.email.toLowerCase(),
      invitationType: InvitationType.ORGANIZATION_MEMBER,
      status: InvitationStatus.PENDING,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      expiresAt: true,
      createdAt: true,
      role: { select: roleSelect },
      organization: {
        select: { id: true, name: true, logoUrl: true },
      },
      invitedByUser: {
        select: { person: { select: { firstName: true, lastName: true } } },
      },
    },
  });
};

export {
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
};
