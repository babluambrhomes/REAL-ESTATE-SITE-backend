import { Router } from "express";
import { protect, requirePermission } from "../../../middlewares";
import { PermissionScope } from "../../../generated/prisma/enums";
import * as c from "./payment.controller";

const router = Router();
router.use(protect);
router.get("/me", c.listMine);
router.post("/order", c.createOrder);
router.post("/confirm", requirePermission(PermissionScope.PLATFORM, "subscription:manage"), c.confirmManual);
export default router;
