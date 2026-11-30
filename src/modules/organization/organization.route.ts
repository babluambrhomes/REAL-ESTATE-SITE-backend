import { Router } from "express";
import organizationDashboardRouter from "./dashboard/dashboard.route";
import memberRouter from "./member/member.route";
import profileRouter from "./profile/profile.route";

const router = Router();

router.use(organizationDashboardRouter);
router.use(memberRouter);
router.use(profileRouter);

export default router;
