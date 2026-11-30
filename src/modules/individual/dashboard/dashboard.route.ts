import { Router } from "express";
import {
  protect,
  checkIndividualSeller,
  checkSellerPermission,
} from "../../../middlewares";
import { getSummary } from "./dashboard.controller";

const router = Router();

router.get(
  "/summary",
  protect,
  checkIndividualSeller,
  checkSellerPermission("dashboard:read"),
  getSummary
);

export default router;
