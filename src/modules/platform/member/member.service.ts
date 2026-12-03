import crypto from "crypto";
import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import {
  getPaginationParams,
  buildPagination,
  getPlatformId,
  getPlatformOrThrow,
} from "../../../helpers";
import {
  InvitationStatus,
  InvitationType,
  MemberScope,
  MemberStatus,
} from "../../../generated/prisma/enums";
import type { Prisma } from "../../../generated/prisma/client";
import {
  AcceptPlatformInvitationInput,
  InvitePlatformEmployeeInput,
  ListPlatformMembersQueryInput,
  UpdateEmployeePermissionsInput,
  UpdatePlatformMemberStatusInput,
} from "./member.validation";
import {
  invitationSelect,
  memberSelect,
  presentMember,
  presentPermissions,
  roleSelect,
} from "../shared/platform.select";
import {
  assertAssignablePermissions,
  ensurePrivateRole,
  syncPrivateRolePermissions,
} from "../shared/platform.permissions";

const DEFAULT_INVITE_TTL_HOURS = 72;

const listMembers = async (query: ListPlatformMembersQueryInput) => {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const { skip, take, page: p, limit: l } = getPaginationParams({ page, limit });

  const where: Prisma.MemberWhereInput = {
    scope: MemberScope.PLATFORM,
    contextId: null,
    ...(query.status
      ? { status: query.status }
      : { status: { not: MemberStatus.REMOVED } }),
  };

  const [platform, members, total] = await Promise.all([
    getPlatformOrThrow(),
    prisma.member.findMany({
      where,
      skip,
      take,
      orderBy: [{ joinedAt: "desc" }],
      select: memberSelect,
    }),
    prisma.member.count({ where }),
  ]);

  return {
    data: members.map((member) => presentMember(member, platform.ownerId)),
    ...buildPagination(total, p, l),
  };
};

const inviteEmployee = async (
  actorUserId: string,
  data: InvitePlatformEmployeeInput
) => {
  const email = data.email.trim().toLowerCase();
  assertAssignablePermissions(data.permissions);

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    const existingMember = await prisma.member.findFirst({
      where: {
        scope: MemberScope.PLATFORM,
        contextId: null,
        userId: existingUser.id,
      },
      select: { id: true, status: true },
    });

    if (existingMember && existingMember.status !== MemberStatus.REMOVED) {
      throw new ApiError(409, `${email} is already a platform member`);
    }
  }

  await prisma.invitation.updateMany({
    where: {
      invitationType: InvitationType.PLATFORM_STAFF,
      email,
      status: InvitationStatus.PENDING,
    },
    data: { status: InvitationStatus.CANCELLED },
  });

  const role = await ensurePrivateRole(email, data.permissions, actorUserId);
  const platformId = await getPlatformId();
  const ttlHours = data.expiresInHours ?? DEFAULT_INVITE_TTL_HOURS;
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  const invitation = await prisma.invitation.create({
    data: {
      invitationType: InvitationType.PLATFORM_STAFF,
      platformId,
      email,
      phone: data.phone,
      token: crypto.randomBytes(32).toString("hex"),
      invitedBy: actorUserId,
      organizationId: null,
      roleId: role.id,
      status: InvitationStatus.PENDING,
      expiresAt,
    },
    select: {
      id: true,
      email: true,
      token: true,
      status: true,
      expiresAt: true,
      createdAt: true,
      role: { select: roleSelect },
    },
  });

  return {
    ...invitation,
    permissions: presentPermissions(invitation.role),
    inviteLink: `/api/v1/platform/invitations/accept?token=${invitation.token}`,
    isExistingUser: Boolean(existingUser),
  };
};

const listInvitations = async () => {
  const invitations = await prisma.invitation.findMany({
    where: { invitationType: InvitationType.PLATFORM_STAFF },
    orderBy: { createdAt: "desc" },
    select: invitationSelect,
  });

  return invitations.map((invitation) => ({
    id: invitation.id,
    email: invitation.email,
    phone: invitation.phone,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
    invitedBy: invitation.invitedByUser,
    permissions: presentPermissions(invitation.role),
  }));
};

const listMyInvitations = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  if (!user?.email) return [];

  const invitations = await prisma.invitation.findMany({
    where: {
      email: user.email.toLowerCase(),
      invitationType: InvitationType.PLATFORM_STAFF,
      status: InvitationStatus.PENDING,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
    select: invitationSelect,
  });

  return invitations.map((invitation) => ({
    id: invitation.id,
    email: invitation.email,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
    invitedBy: invitation.invitedByUser,
    permissions: presentPermissions(invitation.role),
  }));
};

const cancelInvitation = async (invitationId: string) => {
  const invitation = await prisma.invitation.findFirst({
    where: {
      id: invitationId,
      invitationType: InvitationType.PLATFORM_STAFF,
    },
    select: { id: true, status: true },
  });

  if (!invitation) throw new ApiError(404, "Invitation not found");
  if (invitation.status !== InvitationStatus.PENDING) {
    throw new ApiError(409, "This invitation can no longer be cancelled");
  }

  await prisma.invitation.update({
    where: { id: invitation.id },
    data: { status: InvitationStatus.CANCELLED },
  });

  return { id: invitation.id, status: InvitationStatus.CANCELLED };
};

const acceptInvitation = async (
  token: string,
  userId: string
): Promise<{ email: string; permissions: ReturnType<typeof presentPermissions> }> => {
  const invitation = await prisma.invitation.findUnique({
    where: { token },
    select: {
      id: true,
      email: true,
      status: true,
      expiresAt: true,
      invitationType: true,
      roleId: true,
      role: { select: roleSelect },
    },
  });

  if (!invitation) throw new ApiError(404, "This invitation is not valid");
  if (invitation.invitationType !== InvitationType.PLATFORM_STAFF) {
    throw new ApiError(400, "This is not a platform invitation");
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

  if (!user?.email || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    throw new ApiError(
      403,
      `This invitation was sent to ${invitation.email}. Sign in with that email address to accept it.`
    );
  }

  const existingMember = await prisma.member.findFirst({
    where: {
      scope: MemberScope.PLATFORM,
      contextId: null,
      userId,
    },
    select: { id: true, status: true },
  });

  if (existingMember && existingMember.status !== MemberStatus.REMOVED) {
    throw new ApiError(409, "You are already a platform member");
  }

  const platformId = await getPlatformId();

  await prisma.$transaction(async (tx) => {
    if (existingMember) {
      await tx.member.update({
        where: { id: existingMember.id },
        data: { roleId: invitation.roleId, status: MemberStatus.ACTIVE },
      });
    } else {
      await tx.member.create({
        data: {
          scope: MemberScope.PLATFORM,
          contextId: null,
          platformId,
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
  });

  return {
    email: invitation.email,
    permissions: presentPermissions(invitation.role),
  };
};

const loadEditableMember = async (memberId: string, actorUserId: string) => {
  const member = await prisma.member.findFirst({
    where: {
      id: memberId,
      scope: MemberScope.PLATFORM,
      contextId: null,
    },
    select: memberSelect,
  });

  if (!member) throw new ApiError(404, "Platform member not found");

  const platform = await getPlatformOrThrow();
  if (member.userId === platform.ownerId) {
    throw new ApiError(403, "The platform owner cannot be modified");
  }
  if (member.userId === actorUserId) {
    throw new ApiError(403, "You cannot modify your own membership");
  }
  if (!member.role.roleName.startsWith("employee:")) {
    throw new ApiError(403, "This membership is not managed by the admin panel");
  }

  return member;
};

const reloadMember = async (memberId: string) => {
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    select: memberSelect,
  });

  if (!member) throw new ApiError(404, "Platform member not found");

  const platform = await getPlatformOrThrow();
  return presentMember(member, platform.ownerId);
};

const updateEmployeePermissions = async (
  memberId: string,
  actorUserId: string,
  data: UpdateEmployeePermissionsInput
) => {
  const member = await loadEditableMember(memberId, actorUserId);
  await syncPrivateRolePermissions(
    member.role.id,
    data.permissions,
    `Platform employee permissions for ${member.user.email ?? member.id}`
  );
  return reloadMember(member.id);
};

const updateMemberStatus = async (
  memberId: string,
  actorUserId: string,
  data: UpdatePlatformMemberStatusInput
) => {
  const member = await loadEditableMember(memberId, actorUserId);
  await prisma.member.update({
    where: { id: member.id },
    data: { status: data.status },
  });
  return reloadMember(member.id);
};

const removeMember = async (memberId: string, actorUserId: string) => {
  const member = await loadEditableMember(memberId, actorUserId);
  await prisma.member.update({
    where: { id: member.id },
    data: { status: MemberStatus.REMOVED },
  });
  return { id: member.id, status: MemberStatus.REMOVED };
};

export {
  listMembers,
  inviteEmployee,
  listInvitations,
  listMyInvitations,
  cancelInvitation,
  acceptInvitation,
  updateEmployeePermissions,
  updateMemberStatus,
  removeMember,
};
