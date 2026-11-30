import { Router } from "express";
import {
  listFaqs,
  getFaq,
  createFaq,
  updateFaq,
  deleteFaq,
} from "./sellerfaq.controller";
import {
  protect,
  checkSeller,
  checkSellerPermission,
  validate,
} from "../../middlewares";
import { createFaqSchema, updateFaqSchema } from "./sellerfaq.validation";

const router = Router();

const canManageFaq = checkSellerPermission("faq:manage");

router.use(protect);
router.use(checkSeller);

router.get("/", listFaqs);
router.post("/", canManageFaq, validate(createFaqSchema), createFaq);
router.get("/:id", getFaq);
router.patch("/:id", canManageFaq, validate(updateFaqSchema), updateFaq);
router.delete("/:id", canManageFaq, deleteFaq);

export default router;
