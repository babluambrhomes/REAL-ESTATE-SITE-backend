import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import { AuthRequest } from "../../types";
import { requireSellerContext } from "../../helpers";
import {
  CreateBuyerSellerQuestionInput,
  CreateSellerPlatformQuestionInput,
  UpdateCommonQuestionInput,
  AnswerCommonQuestionInput,
  UpdateCommonQuestionStatusInput,
  ListCommonQuestionsQueryInput,
} from "./commonQuestion.validation";
import * as commonQuestionService from "./commonQuestion.service";

// --- Buyer side (buyer → seller) ---

const createBuyerQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.createBuyerQuestion(
    req.user!.id,
    req.body as CreateBuyerSellerQuestionInput
  );
  res.status(201).json(new ApiResponse(201, question, "Question sent to seller"));
});

const listMyQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const questions = await commonQuestionService.listMyQuestions(
    req.user!.id,
    (req as any).validatedQuery as ListCommonQuestionsQueryInput
  );
  res.status(200).json(new ApiResponse(200, questions));
});

const getMyQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.getMyQuestion(
    req.user!.id,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, question));
});

const updateMyQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.updateMyQuestion(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateCommonQuestionInput
  );
  res.status(200).json(new ApiResponse(200, question, "Question updated"));
});

const deleteMyQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await commonQuestionService.deleteMyQuestion(
    req.user!.id,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, result.message));
});

// --- Seller side: buyer → seller inbox ---

const listSellerQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const questions = await commonQuestionService.listSellerQuestions(
    requireSellerContext(req).sellerId,
    (req as any).validatedQuery as ListCommonQuestionsQueryInput
  );
  res.status(200).json(new ApiResponse(200, questions));
});

const getSellerStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  const stats = await commonQuestionService.getSellerStats(
    requireSellerContext(req).sellerId
  );
  res.status(200).json(new ApiResponse(200, stats));
});

const getSellerQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.getSellerQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, question));
});

const answerSellerQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.answerSellerQuestion(
    req.user!.id,
    requireSellerContext(req).sellerId,
    String(req.params.id),
    req.body as AnswerCommonQuestionInput
  );
  res.status(200).json(new ApiResponse(200, question, "Answer sent to buyer"));
});

const updateSellerQuestionStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.updateSellerQuestionStatus(
    requireSellerContext(req).sellerId,
    String(req.params.id),
    req.body as UpdateCommonQuestionStatusInput
  );
  res.status(200).json(new ApiResponse(200, question, "Question status updated"));
});

const deleteSellerQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await commonQuestionService.deleteSellerQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, result.message));
});

// --- Seller side: seller → platform ---

const createSellerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.createSellerPlatformQuestion(
    requireSellerContext(req).sellerId,
    req.body as CreateSellerPlatformQuestionInput
  );
  res.status(201).json(new ApiResponse(201, question, "Question sent to platform"));
});

const listSellerPlatformQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const questions = await commonQuestionService.listSellerPlatformQuestions(
    requireSellerContext(req).sellerId,
    (req as any).validatedQuery as ListCommonQuestionsQueryInput
  );
  res.status(200).json(new ApiResponse(200, questions));
});

const getSellerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.getSellerPlatformQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, question));
});

const updateSellerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.updateSellerPlatformQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id),
    req.body as UpdateCommonQuestionInput
  );
  res.status(200).json(new ApiResponse(200, question, "Question updated"));
});

const deleteSellerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await commonQuestionService.deleteSellerPlatformQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, result.message));
});

// --- Platform side: seller → platform inbox ---

const listPlatformQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const questions = await commonQuestionService.listPlatformQuestions(
    (req as any).validatedQuery as ListCommonQuestionsQueryInput
  );
  res.status(200).json(new ApiResponse(200, questions));
});

const getPlatformStats = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const stats = await commonQuestionService.getPlatformStats();
  res.status(200).json(new ApiResponse(200, stats));
});

const getPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.getPlatformQuestion(
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, question));
});

const answerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.answerPlatformQuestion(
    req.user!.id,
    String(req.params.id),
    req.body as AnswerCommonQuestionInput
  );
  res.status(200).json(new ApiResponse(200, question, "Answer sent to seller"));
});

const updatePlatformQuestionStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await commonQuestionService.updatePlatformQuestionStatus(
    String(req.params.id),
    req.body as UpdateCommonQuestionStatusInput
  );
  res.status(200).json(new ApiResponse(200, question, "Question status updated"));
});

const deletePlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await commonQuestionService.deletePlatformQuestion(
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, result.message));
});

export {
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
  listPlatformQuestions,
  getPlatformStats,
  getPlatformQuestion,
  answerPlatformQuestion,
  updatePlatformQuestionStatus,
  deletePlatformQuestion,
};
