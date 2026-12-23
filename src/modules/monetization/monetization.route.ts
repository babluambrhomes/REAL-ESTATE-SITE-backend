import { Router } from "express";
import subscriptionPlanRouter from "./subscriptionPlan/subscriptionPlan.route";
import addOnRouter from "./addOn/addOn.route";
import subscriptionRouter from "./subscription/subscription.route";
import addOnSubscriptionRouter from "./addOnSubscription/addOnSubscription.route";
import paymentRouter from "./payment/payment.route";

const router = Router();

router.use("/plans", subscriptionPlanRouter);
router.use("/add-ons", addOnRouter);
router.use("/subscriptions", subscriptionRouter);
router.use("/add-on-subscriptions", addOnSubscriptionRouter);
router.use("/payments", paymentRouter);

export default router;
