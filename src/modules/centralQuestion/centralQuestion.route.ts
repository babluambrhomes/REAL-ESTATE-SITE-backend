import { Router } from "express";
import {
  createBuyerQuestion,
  listMyQuestions,
  getMyQuestion,
  updateMyQuestion,
  deleteMyQuestion,
  listSellerQuestions,
  getSellerStats,
  getSellerQuestion,
  answerSellerQuestion,
  updateSellerQuestionStatus,
  deleteSellerQuestion,
  createSellerPlatformQuestion,
  listSellerPlatformQuestions,
  getSellerPlatformQuestion,
  updateSellerPlatformQuestion,
  deleteSellerPlatformQuestion,
} from "./centralQuestion.controller";
import {
  protect,
  checkSeller,
  checkSellerVerified,
  checkSellerPermission,
  validate,
  parseQuery,
  centralQuestionRateLimit,
} from "../../middlewares";
import {
  createBuyerSellerQuestionSchema,
  createSellerPlatformQuestionSchema,
  updateCentralQuestionSchema,
  answerCentralQuestionSchema,
  updateCentralQuestionStatusSchema,
  listCentralQuestionsQuerySchema,
  centralQuestionIdParamsSchema,
} from "./centralQuestion.validation";

const validateId = validate(centralQuestionIdParamsSchema, "params");

const router = Router();

// --- Buyer: seller ko sawal bheje (login compulsory + per-user rate limit) ---
router.post(
  "/",
  protect,
  centralQuestionRateLimit,
  validate(createBuyerSellerQuestionSchema),
  createBuyerQuestion
);

// --- Buyer: apne sawaal (dashboard) ---
const me = Router();
me.use(protect);

me.get("/", parseQuery(listCentralQuestionsQuerySchema), listMyQuestions);
me.get("/:id", validateId, getMyQuestion);
me.patch("/:id", validateId, validate(updateCentralQuestionSchema), updateMyQuestion);
me.delete("/:id", validateId, deleteMyQuestion);

router.use("/me", me);

// --- Seller: buyer ke aaye sawaal + seller → platform sawaal ---
const seller = Router();
seller.use(protect);
seller.use(checkSeller);

const canReadQuestion = checkSellerPermission("centralQuestion:read");
const canAnswerQuestion = checkSellerPermission("centralQuestion:answer");
const canDeleteQuestion = checkSellerPermission("centralQuestion:delete");

// Seller → platform (static paths pehle, taaki /:id se na takrayein)
seller.post(
  "/platform",
  validate(createSellerPlatformQuestionSchema),
  createSellerPlatformQuestion
);
seller.get(
  "/platform",
  parseQuery(listCentralQuestionsQuerySchema),
  listSellerPlatformQuestions
);
seller.get("/platform/:id", validateId, getSellerPlatformQuestion);
seller.patch(
  "/platform/:id",
  validateId,
  validate(updateCentralQuestionSchema),
  updateSellerPlatformQuestion
);
seller.delete("/platform/:id", validateId, deleteSellerPlatformQuestion);

// Buyer → seller inbox (reads for any seller, writes need verified)
seller.get("/", canReadQuestion, parseQuery(listCentralQuestionsQuerySchema), listSellerQuestions);
seller.get("/stats", canReadQuestion, getSellerStats);
seller.get("/:id", canReadQuestion, validateId, getSellerQuestion);
seller.patch(
  "/:id/answer",
  checkSellerVerified,
  canAnswerQuestion,
  validateId,
  validate(answerCentralQuestionSchema),
  answerSellerQuestion
);
seller.patch(
  "/:id/status",
  checkSellerVerified,
  canAnswerQuestion,
  validateId,
  validate(updateCentralQuestionStatusSchema),
  updateSellerQuestionStatus
);
seller.delete("/:id", checkSellerVerified, canDeleteQuestion, validateId, deleteSellerQuestion);

router.use("/seller", seller);

export default router;
