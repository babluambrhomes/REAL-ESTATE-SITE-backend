import { Router } from "express";
import { protect, validate } from "../../../middlewares";
import { createAddOnSubscriptionSchema, cancelAddOnSubscriptionSchema } from "./addOnSubscription.validation";
import * as c from "./addOnSubscription.controller";

const router = Router();
router.use(protect);
router.get("/me", c.listMine);
router.get("/me/:id", c.getMine);
router.post("/", validate(createAddOnSubscriptionSchema), c.subscribe);
router.patch("/:id/cancel", validate(cancelAddOnSubscriptionSchema), c.cancel);
export default router;
