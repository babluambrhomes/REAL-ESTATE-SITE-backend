import { Response } from "express";
import { ApiError, ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import * as memberService from "./member.service";
import {
  AcceptPlatformInvitationInput,
  InvitePlatformEmployeeInput,
  ListPlatformMembersQueryInput,
  UpdateEmployeePermissionsInput,
  UpdatePlatformMemberStatusInput,
} from "./member.validation";

const requireUserId = (req: AuthRequest): string => {
  const userId = req.user?.id;
  if (!userId) throw new ApiError(401, "Not authenticated");
  return userId;
};

const listMembers = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await memberService.listMembers(
    (req as unknown as { validatedQuery: ListPlatformMembersQueryInput }).validatedQuery
  );
  res.status(200).json(new ApiResponse(200, result));
});

const inviteEmployee = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await memberService.inviteEmployee(
    requireUserId(req),
    req.body as InvitePlatformEmployeeInput
  );
  res.status(201).json(new ApiResponse(201, result, "Platform invitation created"));
});

const listInvitations = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const result = await memberService.listInvitations();
  res.status(200).json(new ApiResponse(200, result));
});

const listMyInvitations = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await memberService.listMyInvitations(requireUserId(req));
  res.status(200).json(new ApiResponse(200, result));
});

const cancelInvitation = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await memberService.cancelInvitation(String(req.params.invitationId));
  res.status(200).json(new ApiResponse(200, result, "Invitation cancelled"));
});

const acceptInvitation = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await memberService.acceptInvitation(
    (req.body as AcceptPlatformInvitationInput).token,
    requireUserId(req)
  );
  res.status(200).json(new ApiResponse(200, result, "Platform invitation accepted"));
});

const updateEmployeePermissions = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const result = await memberService.updateEmployeePermissions(
      String(req.params.memberId),
      requireUserId(req),
      req.body as UpdateEmployeePermissionsInput
    );
    res.status(200).json(new ApiResponse(200, result, "Employee permissions updated"));
  }
);

const updateMemberStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await memberService.updateMemberStatus(
    String(req.params.memberId),
    requireUserId(req),
    req.body as UpdatePlatformMemberStatusInput
  );
  res.status(200).json(new ApiResponse(200, result, "Member status updated"));
});

const removeMember = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await memberService.removeMember(
    String(req.params.memberId),
    requireUserId(req)
  );
  res.status(200).json(new ApiResponse(200, result, "Member removed"));
});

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
