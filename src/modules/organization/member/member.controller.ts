import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import {
  AcceptInvitationInput,
  CreateRoleInput,
  InviteMemberInput,
  ListMembersQueryInput,
  UpdateMemberInput,
  UpdateRoleInput,
} from "./member.validation";
import { requireOrgParam, requireUserId } from "../shared/organization.request";
import * as memberService from "./member.service";

const listMembers = asyncHandler(async (req: AuthRequest, res: Response) => {
  const members = await memberService.listMembers(
    requireOrgParam(req),
    (req as unknown as { validatedQuery: ListMembersQueryInput }).validatedQuery
  );
  res.status(200).json(new ApiResponse(200, members));
});

const updateMember = asyncHandler(async (req: AuthRequest, res: Response) => {
  const member = await memberService.updateMember(
    requireOrgParam(req),
    String(req.params.memberId),
    requireUserId(req),
    req.body as UpdateMemberInput
  );
  res.status(200).json(new ApiResponse(200, member, "Member updated"));
});

const removeMember = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await memberService.removeMember(
    requireOrgParam(req),
    String(req.params.memberId),
    requireUserId(req)
  );
  res.status(200).json(new ApiResponse(200, result, "Member removed"));
});

const listRoles = asyncHandler(async (req: AuthRequest, res: Response) => {
  const roles = await memberService.listRoles(requireOrgParam(req));
  res.status(200).json(new ApiResponse(200, roles));
});

const createRole = asyncHandler(async (req: AuthRequest, res: Response) => {
  const role = await memberService.createRole(
    requireOrgParam(req),
    requireUserId(req),
    req.body as CreateRoleInput
  );
  res.status(201).json(new ApiResponse(201, role, "Role created"));
});

const updateRole = asyncHandler(async (req: AuthRequest, res: Response) => {
  const role = await memberService.updateRole(
    requireOrgParam(req),
    String(req.params.roleId),
    req.body as UpdateRoleInput
  );
  res.status(200).json(new ApiResponse(200, role, "Role updated"));
});

const deleteRole = asyncHandler(async (req: AuthRequest, res: Response) => {
  const role = await memberService.deleteRole(
    requireOrgParam(req),
    String(req.params.roleId)
  );
  res.status(200).json(new ApiResponse(200, role, "Role deleted"));
});

const inviteMember = asyncHandler(async (req: AuthRequest, res: Response) => {
  const invitation = await memberService.inviteMember(
    requireOrgParam(req),
    requireUserId(req),
    req.body as InviteMemberInput
  );
  res.status(201).json(
    new ApiResponse(201, invitation, "Invitation created")
  );
});

const listInvitations = asyncHandler(async (req: AuthRequest, res: Response) => {
  const invitations = await memberService.listInvitations(
    requireOrgParam(req)
  );
  res.status(200).json(new ApiResponse(200, invitations));
});

const cancelInvitation = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const result = await memberService.cancelInvitation(
      requireOrgParam(req),
      String(req.params.invitationId)
    );
    res.status(200).json(new ApiResponse(200, result, "Invitation cancelled"));
  }
);

const acceptInvitation = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const { token } = req.body as AcceptInvitationInput;

    const result = await memberService.acceptInvitation(
      token,
      requireUserId(req)
    );
    res
      .status(200)
      .json(
        new ApiResponse(
          200,
          result,
          `You have joined ${result.organization?.name ?? "the organization"}`
        )
      );
  }
);

const listMyInvitations = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const invitations = await memberService.listMyInvitations(
      requireUserId(req)
    );
    res.status(200).json(new ApiResponse(200, invitations));
  }
);

export {
  listMembers,
  updateMember,
  removeMember,
  listRoles,
  createRole,
  updateRole,
  deleteRole,
  inviteMember,
  listInvitations,
  cancelInvitation,
  acceptInvitation,
  listMyInvitations,
};
