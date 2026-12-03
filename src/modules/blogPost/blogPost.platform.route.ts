import { Router } from "express";
import {
  listPosts,
  getPost,
  createPost,
  updatePost,
  changePostStatus,
  archivePost,
  uploadCover,
  removeCover,
} from "./blogPost.platform.controller";
import {
  protect,
  requirePermission,
  validate,
  upload,
} from "../../middlewares";
import { PermissionScope } from "../../generated/prisma/enums";
import {
  createBlogPostSchema,
  updateBlogPostSchema,
  changeStatusSchema,
  postIdParamsSchema,
} from "./blogPost.validation";

const router = Router();

const validateId = validate(postIdParamsSchema, "params");
const canRead = requirePermission(PermissionScope.PLATFORM, "blogPost:read");
const canManage = requirePermission(PermissionScope.PLATFORM, "blogPost:manage");
const canDelete = requirePermission(PermissionScope.PLATFORM, "blogPost:delete");

/**
 * Platform-authored blog articles. Mounted at /api/v1/platform/blog-posts.
 *
 * These posts belong to the singleton Platform row, not to a SellerProfile,
 * and are written by platform staff acting through their PLATFORM membership.
 */
router.get("/", protect, canRead, listPosts);
router.get("/:id", protect, canRead, validateId, getPost);

router.post("/", protect, canManage, validate(createBlogPostSchema), createPost);

router.patch(
  "/:id",
  protect,
  canManage,
  validateId,
  validate(updateBlogPostSchema),
  updatePost
);

router.patch(
  "/:id/status",
  protect,
  canManage,
  validateId,
  validate(changeStatusSchema),
  changePostStatus
);

router.delete("/:id", protect, canDelete, validateId, archivePost);

router.put(
  "/:id/cover",
  protect,
  canManage,
  validateId,
  upload.single("cover"),
  uploadCover
);

router.delete("/:id/cover", protect, canManage, validateId, removeCover);

export default router;
