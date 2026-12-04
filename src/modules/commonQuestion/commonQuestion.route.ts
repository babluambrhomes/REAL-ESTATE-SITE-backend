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
} from "./commonQuestion.controller";
import {
  protect,
  checkSeller,
  checkSellerVerified,
  checkSellerPermission,
  validate,
  parseQuery,
  commonQuestionRateLimit,
} from "../../middlewares";
import {
  createBuyerSellerQuestionSchema,
  createSellerPlatformQuestionSchema,
  updateCommonQuestionSchema,
  answerCommonQuestionSchema,
  updateCommonQuestionStatusSchema,
  listCommonQuestionsQuerySchema,
  commonQuestionIdParamsSchema,
} from "./commonQuestion.validation";

const validateId = validate(commonQuestionIdParamsSchema, "params");

const router = Router();

// --- Buyer: seller ko sawal bheje (login compulsory + per-user rate limit) ---
router.post(
  "/",
  protect,
  commonQuestionRateLimit,
  validate(createBuyerSellerQuestionSchema),
  createBuyerQuestion
);

// --- Buyer: apne sawaal (dashboard) ---
const me = Router();
me.use(protect);

me.get("/", parseQuery(listCommonQuestionsQuerySchema), listMyQuestions);
me.get("/:id", validateId, getMyQuestion);
me.patch("/:id", validateId, validate(updateCommonQuestionSchema), updateMyQuestion);
me.delete("/:id", validateId, deleteMyQuestion);

router.use("/me", me);

// --- Seller: buyer ke aaye sawaal + seller → platform sawaal ---
const seller = Router();
seller.use(protect);
seller.use(checkSeller);

const canReadQuestion = checkSellerPermission("commonQuestion:read");
const canAnswerQuestion = checkSellerPermission("commonQuestion:answer");
const canDeleteQuestion = checkSellerPermission("commonQuestion:delete");

// Seller → platform (static paths pehle, taaki /:id se na takrayein)
seller.post(
  "/platform",
  validate(createSellerPlatformQuestionSchema),
  createSellerPlatformQuestion
);
seller.get(
  "/platform",
  parseQuery(listCommonQuestionsQuerySchema),
  listSellerPlatformQuestions
);
seller.get("/platform/:id", validateId, getSellerPlatformQuestion);
seller.patch(
  "/platform/:id",
  validateId,
  validate(updateCommonQuestionSchema),
  updateSellerPlatformQuestion
);
seller.delete("/platform/:id", validateId, deleteSellerPlatformQuestion);

// Buyer → seller inbox (reads for any seller, writes need verified)
seller.get("/", canReadQuestion, parseQuery(listCommonQuestionsQuerySchema), listSellerQuestions);
seller.get("/stats", canReadQuestion, getSellerStats);
seller.get("/:id", canReadQuestion, validateId, getSellerQuestion);
seller.patch(
  "/:id/answer",
  checkSellerVerified,
  canAnswerQuestion,
  validateId,
  validate(answerCommonQuestionSchema),
  answerSellerQuestion
);
seller.patch(
  "/:id/status",
  checkSellerVerified,
  canAnswerQuestion,
  validateId,
  validate(updateCommonQuestionStatusSchema),
  updateSellerQuestionStatus
);
seller.delete("/:id", checkSellerVerified, canDeleteQuestion, validateId, deleteSellerQuestion);

router.use("/seller", seller);

export default router;
