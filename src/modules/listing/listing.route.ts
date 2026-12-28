import { Router, Response, NextFunction } from "express";
import {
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
} from "./listing.controller";
import { getBrochure } from "./brochure/brochure.controller";
import {
  protect,
  checkSeller,
  checkSellerVerified,
  checkSellerPermission,
  requirePermission,
  validate,
  upload,
} from "../../middlewares";
import { ListingStatus, PermissionScope } from "../../generated/prisma/enums";
import { AuthRequest } from "../../types";
import {
  createListingSchema,
  updateListingSchema,
  updateListingStatusSchema,
  createConfigurationSchema,
  updateConfigurationSchema,
  verifyListingSchema,
  setListingStatusSchema,
  setImagesSchema,
  removeImageSchema,
  listingFormQuerySchema,
} from "./listing.validation";

const router = Router();

const canReadListing = checkSellerPermission("listing:read");
const canCreateListing = checkSellerPermission("listing:create");
const canUpdateListing = checkSellerPermission("listing:update");
const canDeleteListing = checkSellerPermission("listing:delete");
const canPublishListing = checkSellerPermission("listing:publish");

const verifyGuard = requirePermission(PermissionScope.PLATFORM, "listing:verify");
const rejectGuard = requirePermission(PermissionScope.PLATFORM, "listing:reject");
const publishGuard = requirePermission(PermissionScope.PLATFORM, "listing:publish");
const unpublishGuard = requirePermission(PermissionScope.PLATFORM, "listing:unpublish");
const deleteListingGuard = requirePermission(PermissionScope.PLATFORM, "listing:delete");

const guardForVerification = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const status = (
    req.body as { verificationStatus?: string }
  ).verificationStatus;
  return (status === "REJECTED" ? rejectGuard : verifyGuard)(req, res, next);
};

const guardForListingStatus = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const status = (req.body as { listingStatus?: ListingStatus }).listingStatus;
  const guard =
    status === ListingStatus.PUBLISHED
      ? publishGuard
      : status === ListingStatus.REJECTED
      ? rejectGuard
      : status === ListingStatus.DELETED
      ? deleteListingGuard
      : unpublishGuard;
  return guard(req, res, next);
};

router.get("/", listListings);
router.get("/form", validate(listingFormQuerySchema, "query"), getListingForm);
// router.get("/form", protect, validate(listingFormQuerySchema), getListingForm);

router.get("/my", protect, checkSeller, canReadListing, getMyListings);
router.get("/my/:id", protect, checkSeller, canReadListing, getMyListing);

router.post("/", protect, checkSellerVerified, canCreateListing, validate(createListingSchema), createListing);

router.patch("/:id", protect, checkSellerVerified, canUpdateListing, validate(updateListingSchema), updateListing);
router.patch("/:id/status", protect, checkSellerVerified, canPublishListing, validate(updateListingStatusSchema), setListingStatus);
router.delete("/:id", protect, checkSellerVerified, canDeleteListing, deleteListing);

router.post("/:id/images", protect, checkSellerVerified, canUpdateListing, upload.array("images", 10), uploadImages);
router.put("/:id/images", protect, checkSellerVerified, canUpdateListing, validate(setImagesSchema), setImages);
router.delete("/:id/images", protect, checkSellerVerified, canUpdateListing, validate(removeImageSchema), removeImages);

router.post("/:id/configurations", protect, checkSellerVerified, canUpdateListing, validate(createConfigurationSchema), addConfiguration);
router.patch("/:id/configurations/:configurationId", protect, checkSellerVerified, canUpdateListing, validate(updateConfigurationSchema), updateConfiguration);
router.delete("/:id/configurations/:configurationId", protect, checkSellerVerified, canUpdateListing, deleteConfiguration);

router.get("/:id/brochure", protect, getBrochure);

router.get("/admin", protect, requirePermission(PermissionScope.PLATFORM, "listing:read"), adminListListings);
router.patch("/:id/verify", protect, validate(verifyListingSchema), guardForVerification, verifyListing);
router.patch("/:id/listing-status", protect, validate(setListingStatusSchema), guardForListingStatus, setListingStatus);

router.get("/:slug", getPublicListing);

export default router;
