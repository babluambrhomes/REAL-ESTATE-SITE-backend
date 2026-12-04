import { Router } from "express";
import {
  listSellerFaqs,
  getSellerFaq,
  createSellerFaq,
  updateSellerFaq,
  deleteSellerFaq,
} from "./commonFaq.controller";
import {
  protect,
  checkSeller,
  checkSellerPermission,
  validate,
} from "../../middlewares";
import {
  createFaqSchema,
  updateFaqSchema,
  faqIdParamsSchema,
} from "./commonFaq.validation";

const router = Router();

const validateId = validate(faqIdParamsSchema, "params");
const canManageFaq = checkSellerPermission("faq:manage");

router.use(protect);
router.use(checkSeller);

router.get("/", listSellerFaqs);
router.post("/", canManageFaq, validate(createFaqSchema), createSellerFaq);
router.get("/:id", validateId, getSellerFaq);
router.patch("/:id", canManageFaq, validateId, validate(updateFaqSchema), updateSellerFaq);
router.delete("/:id", canManageFaq, validateId, deleteSellerFaq);

export default router;
