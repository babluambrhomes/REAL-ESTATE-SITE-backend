import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import { AuthRequest } from "../../types";
import { requireSellerContext } from "../../helpers";
import {
  CreateFaqInput,
  UpdateFaqInput,
  ListFaqsQueryInput,
} from "./commonFaq.validation";
import * as commonFaqService from "./commonFaq.service";

// --- Seller ---

const listSellerFaqs = asyncHandler(async (req: AuthRequest, res: Response) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const faqs = await commonFaqService.listSellerFaqs(
    requireSellerContext(req).sellerId,
    page,
    limit
  );
  res.status(200).json(new ApiResponse(200, faqs));
});

const getSellerFaq = asyncHandler(async (req: AuthRequest, res: Response) => {
  const faq = await commonFaqService.getSellerFaq(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, faq));
});

const createSellerFaq = asyncHandler(async (req: AuthRequest, res: Response) => {
  const faq = await commonFaqService.createSellerFaq(
    requireSellerContext(req).sellerId,
    req.body as CreateFaqInput
  );
  res.status(201).json(new ApiResponse(201, faq, "FAQ created"));
});

const updateSellerFaq = asyncHandler(async (req: AuthRequest, res: Response) => {
  const faq = await commonFaqService.updateSellerFaq(
    requireSellerContext(req).sellerId,
    String(req.params.id),
    req.body as UpdateFaqInput
  );
  res.status(200).json(new ApiResponse(200, faq, "FAQ updated"));
});

const deleteSellerFaq = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await commonFaqService.deleteSellerFaq(
    requireSellerContext(req).sellerId,
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, result));
});

// --- Platform (manage) ---

const listPlatformFaqs = asyncHandler(async (req: AuthRequest, res: Response) => {
  const faqs = await commonFaqService.listPlatformFaqs(
    (req as any).validatedQuery as ListFaqsQueryInput
  );
  res.status(200).json(new ApiResponse(200, faqs));
});

const getPlatformFaq = asyncHandler(async (req: AuthRequest, res: Response) => {
  const faq = await commonFaqService.getPlatformFaq(String(req.params.id));
  res.status(200).json(new ApiResponse(200, faq));
});

const createPlatformFaq = asyncHandler(async (req: AuthRequest, res: Response) => {
  const faq = await commonFaqService.createPlatformFaq(req.body as CreateFaqInput);
  res.status(201).json(new ApiResponse(201, faq, "FAQ created"));
});

const updatePlatformFaq = asyncHandler(async (req: AuthRequest, res: Response) => {
  const faq = await commonFaqService.updatePlatformFaq(
    String(req.params.id),
    req.body as UpdateFaqInput
  );
  res.status(200).json(new ApiResponse(200, faq, "FAQ updated"));
});

const deletePlatformFaq = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await commonFaqService.deletePlatformFaq(String(req.params.id));
  res.status(200).json(new ApiResponse(200, result));
});

// --- Public ---

const listPublicPlatformFaqs = asyncHandler(
  async (_req: AuthRequest, res: Response) => {
    const faqs = await commonFaqService.listPublicPlatformFaqs();
    res.status(200).json(new ApiResponse(200, faqs));
  }
);

export {
  listSellerFaqs,
  getSellerFaq,
  createSellerFaq,
  updateSellerFaq,
  deleteSellerFaq,
  listPlatformFaqs,
  getPlatformFaq,
  createPlatformFaq,
  updatePlatformFaq,
  deletePlatformFaq,
  listPublicPlatformFaqs,
};
