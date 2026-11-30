import { Router } from "express";
import memberRouter from "./member/member.route";
import platformDashboardRouter from "./dashboard/dashboard.route";

const router = Router();

router.use(platformDashboardRouter);
router.use(memberRouter);

export default router;
