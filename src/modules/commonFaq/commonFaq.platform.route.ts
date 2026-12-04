import { Router } from "express";
import {
  listPlatformFaqs,
  getPlatformFaq,
  createPlatformFaq,
  updatePlatformFaq,
  deletePlatformFaq,
} from "./commonFaq.controller";
import { protect, requirePermission, validate, parseQuery } from "../../middlewares";
import { PermissionScope } from "../../generated/prisma/enums";
import {
  createFaqSchema,
  updateFaqSchema,
  listFaqsQuerySchema,
  faqIdParamsSchema,
} from "./commonFaq.validation";

const router = Router();

const validateId = validate(faqIdParamsSchema, "params");
const canManage = requirePermission(PermissionScope.PLATFORM, "faq:manage");

// Platform staff: apne dynamic FAQs manage karein
router.get("/", protect, canManage, parseQuery(listFaqsQuerySchema), listPlatformFaqs);
router.post("/", protect, canManage, validate(createFaqSchema), createPlatformFaq);
router.get("/:id", protect, canManage, validateId, getPlatformFaq);
router.patch("/:id", protect, canManage, validateId, validate(updateFaqSchema), updatePlatformFaq);
router.delete("/:id", protect, canManage, validateId, deletePlatformFaq);

export default router;
