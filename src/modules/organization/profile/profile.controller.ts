import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../../utils";
import type { AuthRequest } from "../../../types";
import {
  CreateOrganizationInput,
  UpdateOrganizationInput,
} from "./profile.validation";
import { requireOrgParam, requireUserId } from "../shared/organization.request";
import * as profileService from "./profile.service";

const createOrganization = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const organization = await profileService.createOrganization(
      requireUserId(req),
      req.body as CreateOrganizationInput
    );
    res.status(201).json(
      new ApiResponse(
        201,
        organization,
        "Organization created. You are its owner — complete company KYC before publishing listings."
      )
    );
  }
);

const listMyOrganizations = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const organizations = await profileService.listMyOrganizations(
      requireUserId(req)
    );
    res.status(200).json(new ApiResponse(200, organizations));
  }
);

const getOrganization = asyncHandler(async (req: AuthRequest, res: Response) => {
  const organization = await profileService.getOrganization(
    requireOrgParam(req),
    requireUserId(req)
  );
  res.status(200).json(new ApiResponse(200, organization));
});

const updateOrganization = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    const organization = await profileService.updateOrganization(
      requireOrgParam(req),
      req.body as UpdateOrganizationInput,
      requireUserId(req)
    );
    res.status(200).json(new ApiResponse(200, organization, "Organization updated"));
  }
);

export {
  createOrganization,
  listMyOrganizations,
  getOrganization,
  updateOrganization,
};
