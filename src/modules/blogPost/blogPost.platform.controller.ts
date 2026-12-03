import { Response } from "express";
import { z } from "zod";
import { ApiResponse, asyncHandler, ApiError } from "../../utils";
import { AuthRequest } from "../../types";
import { getPlatformOrThrow } from "../../helpers";
import {
  myPostsQuerySchema,
  CreateBlogPostInput,
  UpdateBlogPostInput,
  ChangeStatusInput,
} from "./blogPost.validation";
import * as blogPostService from "./blogPost.service";

const parseOrThrow = <T extends z.ZodType>(
  schema: T,
  value: unknown
): z.infer<T> => {
  const result = schema.safeParse(value ?? {});
  if (!result.success) {
    throw new ApiError(400, result.error.issues[0]?.message ?? "Invalid query");
  }
  return result.data;
};

const requireUserId = (req: AuthRequest): string => {
  const userId = req.user?.id;
  if (!userId) throw new ApiError(401, "Not authenticated");
  return userId;
};

const listPosts = asyncHandler(async (req: AuthRequest, res: Response) => {
  const platform = await getPlatformOrThrow();
  const result = await blogPostService.listPlatformPosts(
    platform.id,
    requireUserId(req),
    parseOrThrow(myPostsQuerySchema, req.query)
  );
  res.status(200).json(new ApiResponse(200, result));
});

const getPost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const platform = await getPlatformOrThrow();
  const post = await blogPostService.getPlatformPost(
    platform.id,
    requireUserId(req),
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, post));
});

const createPost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const platform = await getPlatformOrThrow();
  const post = await blogPostService.createPlatformPost(
    platform.id,
    requireUserId(req),
    req.body as CreateBlogPostInput
  );
  res.status(201).json(
    new ApiResponse(201, post, "Platform blog post created as a draft")
  );
});

const updatePost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const platform = await getPlatformOrThrow();
  const post = await blogPostService.updatePlatformPost(
    platform.id,
    requireUserId(req),
    String(req.params.id),
    req.body as UpdateBlogPostInput
  );
  res.status(200).json(new ApiResponse(200, post, "Platform blog post updated"));
});

const changePostStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const platform = await getPlatformOrThrow();
  const post = await blogPostService.changePlatformPostStatus(
    platform.id,
    requireUserId(req),
    String(req.params.id),
    req.body as ChangeStatusInput
  );
  res.status(200).json(new ApiResponse(200, post, `Blog post is now ${post.status}`));
});

const archivePost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const platform = await getPlatformOrThrow();
  await blogPostService.archivePlatformPost(
    platform.id,
    requireUserId(req),
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, { message: "Blog post archived" }));
});

const uploadCover = asyncHandler(async (req: AuthRequest, res: Response) => {
  const file = req.file;
  if (!file) {
    throw new ApiError(400, "Cover image file is required");
  }

  const platform = await getPlatformOrThrow();
  const post = await blogPostService.uploadPlatformCover(
    platform.id,
    requireUserId(req),
    String(req.params.id),
    file
  );
  res.status(200).json(new ApiResponse(200, post, "Cover image updated"));
});

const removeCover = asyncHandler(async (req: AuthRequest, res: Response) => {
  const platform = await getPlatformOrThrow();
  const post = await blogPostService.removePlatformCover(
    platform.id,
    requireUserId(req),
    String(req.params.id)
  );
  res.status(200).json(new ApiResponse(200, post, "Cover image removed"));
});

export {
  listPosts,
  getPost,
  createPost,
  updatePost,
  changePostStatus,
  archivePost,
  uploadCover,
  removeCover,
};
