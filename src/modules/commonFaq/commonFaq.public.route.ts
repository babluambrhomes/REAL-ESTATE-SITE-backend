import { Router } from "express";
import { listPublicPlatformFaqs } from "./commonFaq.controller";

const router = Router();

// Public: platform ke active FAQs (site/help page ke liye)
router.get("/", listPublicPlatformFaqs);

export default router;
