import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import { AuthRequest } from "../../types";
import { requireSellerContext } from "../../helpers";
import {
  CreateBuyerSellerQuestionInput,
  CreateSellerPlatformQuestionInput,
  UpdateCentralQuestionInput,
  AnswerCentralQuestionInput,
  UpdateCentralQuestionStatusInput,
  ListCentralQuestionsQueryInput,
} from "./centralQuestion.validation";
import * as centralQuestionService from "./centralQuestion.service";

// --- Buyer side (buyer → seller) ---

const createBuyerQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.createBuyerQuestion(
    req.user!.id,
    req.body as CreateBuyerSellerQuestionInput
  );
  res.status(201).json(new ApiResponse(201, question, "Question sent to seller"));
});

const listMyQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const questions = await centralQuestionService.listMyQuestions(
    req.user!.id,
    (req as any).validatedQuery as ListCentralQuestionsQueryInput
  );
  res.status(200).json(new ApiResponse(200, questions));
});

const getMyQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.getMyQuestion(
    req.user!.id,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, question));
});

const updateMyQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.updateMyQuestion(
    req.user!.id,
    String(req.params.id),
    req.body as UpdateCentralQuestionInput
  );
  res.status(200).json(new ApiResponse(200, question, "Question updated"));
});

const deleteMyQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await centralQuestionService.deleteMyQuestion(
    req.user!.id,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, result.message));
});

// --- Seller side: buyer → seller inbox ---

const listSellerQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const questions = await centralQuestionService.listSellerQuestions(
    requireSellerContext(req).sellerId,
    (req as any).validatedQuery as ListCentralQuestionsQueryInput
  );
  res.status(200).json(new ApiResponse(200, questions));
});

const getSellerStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  const stats = await centralQuestionService.getSellerStats(
    requireSellerContext(req).sellerId
  );
  res.status(200).json(new ApiResponse(200, stats));
});

const getSellerQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.getSellerQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, question));
});

const answerSellerQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.answerSellerQuestion(
    req.user!.id,
    requireSellerContext(req).sellerId,
    String(req.params.id),
    req.body as AnswerCentralQuestionInput
  );
  res.status(200).json(new ApiResponse(200, question, "Answer sent to buyer"));
});

const updateSellerQuestionStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.updateSellerQuestionStatus(
    requireSellerContext(req).sellerId,
    String(req.params.id),
    req.body as UpdateCentralQuestionStatusInput
  );
  res.status(200).json(new ApiResponse(200, question, "Question status updated"));
});

const deleteSellerQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await centralQuestionService.deleteSellerQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, result.message));
});

// --- Seller side: seller → platform ---

const createSellerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.createSellerPlatformQuestion(
    requireSellerContext(req).sellerId,
    req.body as CreateSellerPlatformQuestionInput
  );
  res.status(201).json(new ApiResponse(201, question, "Question sent to platform"));
});

const listSellerPlatformQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const questions = await centralQuestionService.listSellerPlatformQuestions(
    requireSellerContext(req).sellerId,
    (req as any).validatedQuery as ListCentralQuestionsQueryInput
  );
  res.status(200).json(new ApiResponse(200, questions));
});

const getSellerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.getSellerPlatformQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, question));
});

const updateSellerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.updateSellerPlatformQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id),
    req.body as UpdateCentralQuestionInput
  );
  res.status(200).json(new ApiResponse(200, question, "Question updated"));
});

const deleteSellerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await centralQuestionService.deleteSellerPlatformQuestion(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result, result.message));
});

// --- Platform side: seller → platform inbox ---

const listPlatformQuestions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const questions = await centralQuestionService.listPlatformQuestions(
    (req as any).validatedQuery as ListCentralQuestionsQueryInput
  );
  res.status(200).json(new ApiResponse(200, questions));
});

const getPlatformStats = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const stats = await centralQuestionService.getPlatformStats();
  res.status(200).json(new ApiResponse(200, stats));
});

const getPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.getPlatformQuestion(
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, question));
});

const answerPlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.answerPlatformQuestion(
    req.user!.id,
    String(req.params.id),
    req.body as AnswerCentralQuestionInput
  );
  res.status(200).json(new ApiResponse(200, question, "Answer sent to seller"));
});

const updatePlatformQuestionStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const question = await centralQuestionService.updatePlatformQuestionStatus(
    String(req.params.id),
    req.body as UpdateCentralQuestionStatusInput
  );
  res.status(200).json(new ApiResponse(200, question, "Question status updated"));
});

const deletePlatformQuestion = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await centralQuestionService.deletePlatformQuestion(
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
