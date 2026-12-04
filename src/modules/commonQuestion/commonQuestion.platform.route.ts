import { Router } from "express";
import {
  listPlatformQuestions,
  getPlatformStats,
  getPlatformQuestion,
  answerPlatformQuestion,
  updatePlatformQuestionStatus,
  deletePlatformQuestion,
} from "./commonQuestion.controller";
import { protect, requirePermission, validate, parseQuery } from "../../middlewares";
import { PermissionScope } from "../../generated/prisma/enums";
import {
  answerCommonQuestionSchema,
  updateCommonQuestionStatusSchema,
  listCommonQuestionsQuerySchema,
  commonQuestionIdParamsSchema,
} from "./commonQuestion.validation";

const validateId = validate(commonQuestionIdParamsSchema, "params");

const router = Router();

const canRead = requirePermission(PermissionScope.PLATFORM, "commonQuestion:read");
const canAnswer = requirePermission(PermissionScope.PLATFORM, "commonQuestion:answer");
const canDelete = requirePermission(PermissionScope.PLATFORM, "commonQuestion:delete");

// Platform staff: seller → platform sawaal (inbox)
router.get("/", protect, canRead, parseQuery(listCommonQuestionsQuerySchema), listPlatformQuestions);
router.get("/stats", protect, canRead, getPlatformStats);
router.get("/:id", protect, canRead, validateId, getPlatformQuestion);

router.patch(
  "/:id/answer",
  protect,
  canAnswer,
  validateId,
  validate(answerCommonQuestionSchema),
  answerPlatformQuestion
);
router.patch(
  "/:id/status",
  protect,
  canAnswer,
  validateId,
  validate(updateCommonQuestionStatusSchema),
  updatePlatformQuestionStatus
);
router.delete("/:id", protect, canDelete, validateId, deletePlatformQuestion);

export default router;
