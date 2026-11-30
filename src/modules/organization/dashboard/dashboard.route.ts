import { Router } from "express";
import {
  protect,
  checkOrgMember,
  checkSellerPermission,
} from "../../../middlewares";
import { getSummary } from "./dashboard.controller";

const router = Router();

router.get(
  "/:orgId/dashboard/summary",
  protect,
  checkOrgMember,
  checkSellerPermission("dashboard:read"),
  getSummary
);

export default router;
