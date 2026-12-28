import { Response } from "express";
import { ApiError, ApiResponse, asyncHandler } from "../../utils";
import { AuthRequest } from "../../types";
import { requireSellerContext } from "../../helpers";
import { ListingStatus, VerificationStatus } from "../../generated/prisma/enums";
import {
  CreateListingInput,
  UpdateListingInput,
  CreateConfigurationInput,
  UpdateConfigurationInput,
  ListQueryInput,
  listQuerySchema,
  listingFormQuerySchema,
  ListingFormQueryInput,
} from "./listing.validation";
import {
  LISTING_FORM_OPTIONS,
  getListingFormDefinition,
  normalizeListingType,
} from "./LISTING_FORM_CATALOG";
import * as listingService from "./listing.service";

const getListingForm = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = listingFormQuerySchema.safeParse(req.query ?? {});
  if (!result.success) {
    throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid query");
  }
  const query: ListingFormQueryInput = result.data;
  const requestedListingType = (query.listingType ?? query.propertyType)!;
  const definition = getListingFormDefinition(
    requestedListingType,
    query.transactionType
  )!;
  const upperRequested = requestedListingType.trim().toUpperCase();
  res.status(200).json(
    new ApiResponse(200, {
      ...definition,
      requestedListingType: upperRequested,
      aliasApplied:
        normalizeListingType(upperRequested) !== upperRequested
          ? upperRequested
          : null,
      options: LISTING_FORM_OPTIONS,
    })
  );
});

const listListings = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = listQuerySchema.safeParse(req.query ?? {});
  if (!result.success) {
    throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid query");
  }
  const query: ListQueryInput = result.data;
  const data = await listingService.listPublicListings(query);
  res.status(200).json(new ApiResponse(200, data));
});

const getPublicListing = asyncHandler(async (req: AuthRequest, res: Response) => {
  const listing = await listingService.getPublicListing(
    String(req.params.slug),
    req.user?.id
  );
  res.status(200).json(new ApiResponse(200, listing));
});

const getMyListings = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await listingService.getMyListings(
    requireSellerContext(req),
    {
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      listingStatus: req.query.listingStatus ? String(req.query.listingStatus) : undefined,
      includeDeleted: req.query.includeDeleted ? String(req.query.includeDeleted) : undefined,
    }
  );
  res.status(200).json(new ApiResponse(200, result));
});

const getMyListing = asyncHandler(async (req: AuthRequest, res: Response) => {
  const listing = await listingService.getMyListing(
    requireSellerContext(req),
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, listing));
});

const createListing = asyncHandler(async (req: AuthRequest, res: Response) => {
  const listing = await listingService.createListing(
    requireSellerContext(req),
    req.body as CreateListingInput
  );
  res.status(201).json(new ApiResponse(201, listing, "Listing created"));
});

const updateListing = asyncHandler(async (req: AuthRequest, res: Response) => {
  const listing = await listingService.updateListing(
    requireSellerContext(req),
    String(req.params.id),
    req.body as UpdateListingInput
  );
  res.status(200).json(new ApiResponse(200, listing, "Listing updated"));
});

const deleteListing = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await listingService.softDeleteListing(
    requireSellerContext(req),
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, "Listing deleted"));
});

const uploadImages = asyncHandler(async (req: AuthRequest, res: Response) => {
  const files = (req.files as Express.Multer.File[]) ?? [];
  if (files.length === 0) {
    res.status(400).json(new ApiResponse(400, null, "No files uploaded"));
    return;
  }

  const listing = await listingService.addImages(
    requireSellerContext(req),
    String(req.params.id),
    files
  );
  res.status(200).json(new ApiResponse(200, listing, "Images uploaded"));
});

const setImages = asyncHandler(async (req: AuthRequest, res: Response) => {
  const listing = await listingService.setImageOrder(
    requireSellerContext(req),
    String(req.params.id),
    (req.body as { images: { url: string; isFeatured?: boolean }[] }).images
  );
  res.status(200).json(new ApiResponse(200, listing, "Images updated"));
});

const removeImages = asyncHandler(async (req: AuthRequest, res: Response) => {
  const listing = await listingService.removeImage(
    requireSellerContext(req),
    String(req.params.id),
    (req.body as { url: string }).url
  );
  res.status(200).json(new ApiResponse(200, listing, "Image removed"));
});

const addConfiguration = asyncHandler(async (req: AuthRequest, res: Response) => {
  const config = await listingService.addConfiguration(
    requireSellerContext(req),
    String(req.params.id),
    req.body as CreateConfigurationInput
  );
  res.status(201).json(new ApiResponse(201, config, "Configuration created"));
});

const updateConfiguration = asyncHandler(async (req: AuthRequest, res: Response) => {
  const config = await listingService.updateConfiguration(
    requireSellerContext(req),
    String(req.params.id),
    String(req.params.configurationId),
    req.body as UpdateConfigurationInput
  );
  res.status(200).json(new ApiResponse(200, config, "Configuration updated"));
});

const deleteConfiguration = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await listingService.deleteConfiguration(
    requireSellerContext(req),
    String(req.params.id),
    String(req.params.configurationId)
  );
  res.status(200).json(new ApiResponse(200, result));
});

const adminListListings = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await listingService.adminListListings(
    req.query as unknown as {
      page?: number;
      limit?: number;
      listingStatus?: string;
      verificationStatus?: string;
      organizationId?: string;
      userId?: string;
    }
  );
  res.status(200).json(new ApiResponse(200, result));
});

const verifyListing = asyncHandler(async (req: AuthRequest, res: Response) => {
  const listing = await listingService.verifyListing(
    req.user!.id,
    String(req.params.id),
    (req.body as { verificationStatus: VerificationStatus }).verificationStatus
  );
  res.status(200).json(new ApiResponse(200, listing, "Listing verification updated"));
});

const setListingStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const listing = await listingService.setListingStatus(
    req.user!.id,
    String(req.params.id),
    (req.body as { listingStatus: ListingStatus }).listingStatus
  );
  res.status(200).json(new ApiResponse(200, listing, "Listing status updated"));
});

export {
  getListingForm,
  listListings,
  getPublicListing,
  getMyListings,
  getMyListing,
  createListing,
  updateListing,
  deleteListing,
  uploadImages,
  setImages,
  removeImages,
  addConfiguration,
  updateConfiguration,
  deleteConfiguration,
  adminListListings,
  verifyListing,
  setListingStatus,
};
