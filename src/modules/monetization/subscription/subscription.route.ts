import { Router } from "express";
import { protect, validate } from "../../../middlewares";
import { subscribePlanSchema, cancelSubscriptionSchema } from "./subscription.validation";
import * as c from "./subscription.controller";

const router = Router();
router.use(protect);
router.get("/me", c.listMine);
router.get("/me/:id", c.getMine);
router.post("/", validate(subscribePlanSchema), c.subscribe);
router.patch("/:id/cancel", validate(cancelSubscriptionSchema), c.cancel);
export default router;
