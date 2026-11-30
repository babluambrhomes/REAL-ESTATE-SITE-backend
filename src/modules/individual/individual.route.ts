import { Router } from "express";
import dashboardRouter from "./dashboard/dashboard.route";

const router = Router();

router.use("/dashboard", dashboardRouter);

export default router;
