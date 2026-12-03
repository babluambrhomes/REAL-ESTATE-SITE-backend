import { Router } from "express";
import {
  listPlatformQuestions,
  getPlatformStats,
  getPlatformQuestion,
  answerPlatformQuestion,
  updatePlatformQuestionStatus,
  deletePlatformQuestion,
} from "./centralQuestion.controller";
import { protect, requirePermission, validate, parseQuery } from "../../middlewares";
import { PermissionScope } from "../../generated/prisma/enums";
import {
  answerCentralQuestionSchema,
  updateCentralQuestionStatusSchema,
  listCentralQuestionsQuerySchema,
  centralQuestionIdParamsSchema,
} from "./centralQuestion.validation";

const validateId = validate(centralQuestionIdParamsSchema, "params");

const router = Router();

const canRead = requirePermission(PermissionScope.PLATFORM, "centralQuestion:read");
const canAnswer = requirePermission(PermissionScope.PLATFORM, "centralQuestion:answer");
const canDelete = requirePermission(PermissionScope.PLATFORM, "centralQuestion:delete");

// Platform staff: seller → platform sawaal (inbox)
router.get("/", protect, canRead, parseQuery(listCentralQuestionsQuerySchema), listPlatformQuestions);
router.get("/stats", protect, canRead, getPlatformStats);
router.get("/:id", protect, canRead, validateId, getPlatformQuestion);

router.patch(
  "/:id/answer",
  protect,
  canAnswer,
  validateId,
  validate(answerCentralQuestionSchema),
  answerPlatformQuestion
);
router.patch(
  "/:id/status",
  protect,
  canAnswer,
  validateId,
  validate(updateCentralQuestionStatusSchema),
  updatePlatformQuestionStatus
);
router.delete("/:id", protect, canDelete, validateId, deletePlatformQuestion);

export default router;
