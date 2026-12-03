import path from "path";
import slugify from "slugify";
import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import {
  getPaginationParams,
  buildPagination,
  withUniqueRetry,
  sellerIdentitySelect,
  uploadLocalFile,
  deleteStoredFile,
} from "../../helpers";
import { processImage } from "../../workers/image/imageWorker.pool";
import {
  BlogPostSource,
  BlogStatus,
  SellerStatus,
} from "../../generated/prisma/enums";
import { Prisma } from "../../generated/prisma/client";
import { SellerContext } from "../../types";
import {
  CreateBlogPostInput,
  UpdateBlogPostInput,
  ChangeStatusInput,
  MyPostsQueryInput,
  PublicFeedQueryInput,
} from "./blogPost.validation";

/**
 * Seller blog posts.
 *
 * Every table involved here hangs off SellerProfile, so an organization gets
 * blog posts for free: an org member resolves to the org's shared profile via
 * checkSeller and the post belongs to the company, not to the person. The
 * author is the acting user, which is why two colleagues at the same company
 * produce posts with different `authorId` but the same `sellerId`.
 *
 * The same read/write pipeline also serves platform-authored articles. A
 * platform post is owned by the singleton Platform row instead of a
 * SellerProfile, so every ownership query is expressed through
 * BlogOwnerContext rather than assuming a sellerId.
 *
 * Two ownership rules hold throughout:
 *   owner     always comes from the resolved seller/platform context, never
 *             from the body
 *   authorId  always the acting user, never from the body
 */

interface BlogOwnerContext {
  source: BlogPostSource;
  userId: string;
  sellerId: string | null;
  organizationId: string | null;
  platformId: string | null;
}

const sellerBlogOwner = (ctx: SellerContext): BlogOwnerContext => ({
  source: BlogPostSource.SELLER,
  userId: ctx.userId,
  sellerId: ctx.sellerId,
  organizationId: ctx.organizationId,
  platformId: null,
});

const platformBlogOwner = (
  platformId: string,
  userId: string
): BlogOwnerContext => ({
  source: BlogPostSource.PLATFORM,
  userId,
  sellerId: null,
  organizationId: null,
  platformId,
});

const ownerWhere = (ctx: BlogOwnerContext): Prisma.BlogPostWhereInput =>
  ctx.source === BlogPostSource.PLATFORM
    ? { source: BlogPostSource.PLATFORM, platformId: ctx.platformId }
    : { source: BlogPostSource.SELLER, sellerId: ctx.sellerId };

const ownerCreateData = (ctx: BlogOwnerContext) => ({
  source: ctx.source,
  sellerId: ctx.sellerId,
  organizationId: ctx.organizationId,
  platformId: ctx.platformId,
});

// Owner's view — includes the workflow fields the public never sees.
const postManageSelect = {
  id: true,
  source: true,
  sellerId: true,
  organizationId: true,
  platformId: true,
  authorId: true,
  title: true,
  slug: true,
  content: true,
  excerpt: true,
  coverImage: true,
  images: true,
  tags: true,
  metaTitle: true,
  metaDescription: true,
  metaKeywords: true,
  status: true,
  publishedAt: true,
  viewsCount: true,
  createdAt: true,
  updatedAt: true,
} as const;

// One author block, shared by the card and the detail selects. A post without
// an author is possible in principle (the author user was deleted), so every
// field is read defensively downstream rather than assumed present.
const authorSelect = {
  id: true,
  person: {
    select: { firstName: true, lastName: true, avatarUrl: true },
  },
} as const;

const publicCardSelect = {
  id: true,
  source: true,
  slug: true,
  title: true,
  excerpt: true,
  coverImage: true,
  tags: true,
  viewsCount: true,
  publishedAt: true,
  createdAt: true,
  seller: { select: sellerIdentitySelect },
  author: { select: authorSelect },
} as const;

const publicDetailSelect = {
  ...publicCardSelect,
  content: true,
  images: true,
  metaTitle: true,
  metaDescription: true,
  metaKeywords: true,
  updatedAt: true,
} as const;

const MAX_SLUG_ATTEMPTS = 50;
const MAX_SLUG_BASE_LENGTH = 120;

/**
 * Builds a slug that no other post on the platform is using.
 *
 * `slug` is UNIQUE across the whole table, not per seller, so "home-loan-tips"
 * can only ever be claimed once even though two unrelated sellers will both
 * want it. Rather than stamping every URL with a random suffix the way
 * generateSlug does for seller profiles, the first claimant gets the clean
 * slug and later ones get -2, -3. URLs stay readable and stay unique.
 */
const uniquePostSlug = async (title: string): Promise<string> => {
  const base =
    slugify(title, { lower: true, strict: true })
      .slice(0, MAX_SLUG_BASE_LENGTH)
      .replace(/-+$/, "") || "post";

  const clashes = await prisma.blogPost.findMany({
    where: { OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }] },
    select: { slug: true },
  });

  if (!clashes.some((row) => row.slug === base)) return base;

  const taken = new Set(clashes.map((row) => row.slug));
  for (let n = 2; n <= MAX_SLUG_ATTEMPTS; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }

  throw new ApiError(
    409,
    "Could not generate a unique URL for this post — please use a different title"
  );
};

/**
 * Ownership check for a single post.
 *
 * Filters on sellerId inline rather than after fetching, so a post belonging
 * to another seller is never even loaded. 404 rather than 403 so the response
 * does not confirm that someone else's post exists.
 */
const findOwnPost = async (ctx: BlogOwnerContext, id: string) => {
  const post = await prisma.blogPost.findFirst({
    where: { id, ...ownerWhere(ctx) },
    select: postManageSelect,
  });

  if (!post) {
    throw new ApiError(404, "Blog post not found");
  }

  return post;
};

/**
 * Legal status moves.
 *
 * The point of listing these instead of just accepting any enum value is that
 * ARCHIVED is this model's soft delete. Allowing PUBLISHED → ARCHIVED but not
 * ARCHIVED → PUBLISHED means an archived post can only come back as a draft
 * that someone re-publishes on purpose, which keeps the publish decision
 * explicit rather than a side effect of un-archiving.
 */
const ALLOWED_TRANSITIONS: Record<BlogStatus, readonly BlogStatus[]> = {
  [BlogStatus.DRAFT]: [BlogStatus.PUBLISHED, BlogStatus.ARCHIVED],
  [BlogStatus.PUBLISHED]: [BlogStatus.DRAFT, BlogStatus.ARCHIVED],
  [BlogStatus.ARCHIVED]: [BlogStatus.DRAFT],
};

const listOwnPosts = async (
  ctx: BlogOwnerContext,
  query: MyPostsQueryInput
) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const where: Prisma.BlogPostWhereInput = {
    ...ownerWhere(ctx),
    ...(query.status ? { status: query.status as BlogStatus } : {}),
  };

  const [posts, total] = await prisma.$transaction([
    prisma.blogPost.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip,
      take,
      select: postManageSelect,
    }),
    prisma.blogPost.count({ where }),
  ]);

  return { data: posts, ...buildPagination(total, page, limit) };
};

const getOwnPost = async (ctx: BlogOwnerContext, id: string) => {
  return findOwnPost(ctx, id);
};

const createOwnPost = async (
  ctx: BlogOwnerContext,
  data: CreateBlogPostInput
) => {
  // The slug is resolved inside the retried closure on purpose. Two callers
  // publishing "Home Loan Tips" at the same moment both read "home-loan-tips"
  // as free, one loses with P2002, and the retry re-derives a slug that is
  // now taken.
  return withUniqueRetry(async () => {
    const slug = await uniquePostSlug(data.title);

    return prisma.blogPost.create({
      data: {
        ...ownerCreateData(ctx),
        authorId: ctx.userId,
        title: data.title,
        slug,
        content: data.content,
        excerpt: data.excerpt,
        images: data.images,
        tags: data.tags,
        metaTitle: data.metaTitle,
        metaDescription: data.metaDescription,
        metaKeywords: data.metaKeywords,
        status: BlogStatus.DRAFT,
      },
      select: postManageSelect,
    });
  });
};

const listMyPosts = async (ctx: SellerContext, query: MyPostsQueryInput) =>
  listOwnPosts(sellerBlogOwner(ctx), query);

const getMyPost = async (ctx: SellerContext, id: string) =>
  getOwnPost(sellerBlogOwner(ctx), id);

const createPost = async (ctx: SellerContext, data: CreateBlogPostInput) =>
  createOwnPost(sellerBlogOwner(ctx), data);

const listPlatformPosts = async (
  platformId: string,
  userId: string,
  query: MyPostsQueryInput
) => listOwnPosts(platformBlogOwner(platformId, userId), query);

const getPlatformPost = async (
  platformId: string,
  userId: string,
  id: string
) => getOwnPost(platformBlogOwner(platformId, userId), id);

const createPlatformPost = async (
  platformId: string,
  userId: string,
  data: CreateBlogPostInput
) => createOwnPost(platformBlogOwner(platformId, userId), data);

const updateOwnPost = async (
  ctx: BlogOwnerContext,
  id: string,
  data: UpdateBlogPostInput
) => {
  const post = await findOwnPost(ctx, id);

  return prisma.blogPost.update({
    where: { id: post.id },
    data,
    select: postManageSelect,
  });
};

const changeOwnPostStatus = async (
  ctx: BlogOwnerContext,
  id: string,
  data: ChangeStatusInput
) => {
  const post = await findOwnPost(ctx, id);
  const next = data.status as BlogStatus;

  // Re-sending the current status is a no-op, not an error — idempotent
  // retries should not fail.
  if (next === post.status) return post;

  if (!ALLOWED_TRANSITIONS[post.status].includes(next)) {
    throw new ApiError(
      400,
      `Cannot change a ${post.status} post to ${next}`
    );
  }

  // publishedAt records when the post last went live. Coming off PUBLISHED
  // clears it, so it never disagrees with `status`.
  const publishedAt =
    next === BlogStatus.PUBLISHED ? post.publishedAt ?? new Date() : null;

  return prisma.blogPost.update({
    where: { id: post.id },
    data: { status: next, publishedAt },
    select: postManageSelect,
  });
};

/** DELETE /:id — soft delete via ARCHIVED, per the model's soft-delete design. */
const archiveOwnPost = async (ctx: BlogOwnerContext, id: string) => {
  const post = await findOwnPost(ctx, id);

  if (post.status === BlogStatus.ARCHIVED) return post;

  return prisma.blogPost.update({
    where: { id: post.id },
    data: { status: BlogStatus.ARCHIVED, publishedAt: null },
    select: postManageSelect,
  });
};

const updatePost = async (
  ctx: SellerContext,
  id: string,
  data: UpdateBlogPostInput
) => updateOwnPost(sellerBlogOwner(ctx), id, data);

const changePostStatus = async (
  ctx: SellerContext,
  id: string,
  data: ChangeStatusInput
) => changeOwnPostStatus(sellerBlogOwner(ctx), id, data);

const archivePost = async (ctx: SellerContext, id: string) =>
  archiveOwnPost(sellerBlogOwner(ctx), id);

const updatePlatformPost = async (
  platformId: string,
  userId: string,
  id: string,
  data: UpdateBlogPostInput
) => updateOwnPost(platformBlogOwner(platformId, userId), id, data);

const changePlatformPostStatus = async (
  platformId: string,
  userId: string,
  id: string,
  data: ChangeStatusInput
) => changeOwnPostStatus(platformBlogOwner(platformId, userId), id, data);

const archivePlatformPost = async (
  platformId: string,
  userId: string,
  id: string
) => archiveOwnPost(platformBlogOwner(platformId, userId), id);

const uploadOwnCover = async (
  ctx: BlogOwnerContext,
  id: string,
  file: Express.Multer.File
) => {
  const post = await findOwnPost(ctx, id);
  const previous = post.coverImage;

  const parsed = path.parse(file.path);
  const result = await processImage({
    inputPath: file.path,
    outputDir: parsed.dir,
    originalName: path.parse(file.originalname).name,
    deleteOriginal: true,
    outputs: [
      {
        suffix: "blog-cover",
        // 1200x630 is the Open Graph image size — the cover doubles as the
        // social share card, so a square crop would break link previews.
        width: 1200,
        height: 630,
        fit: "cover",
        format: "webp",
        quality: 82,
      },
    ],
  });

  if (!result.ok) {
    throw new ApiError(500, result.error || "Image processing failed");
  }

  const uploaded = await uploadLocalFile(
    result.outputs[0],
    "blog-posts/cover",
    "image/webp"
  );
  if (!uploaded.url) {
    throw new ApiError(500, "Public image URL is missing");
  }

  const updated = await prisma.blogPost.update({
    where: { id: post.id },
    data: { coverImage: uploaded.url },
    select: postManageSelect,
  });

  await deleteStoredFile(previous);

  return updated;
};

const removeOwnCover = async (ctx: BlogOwnerContext, id: string) => {
  const post = await findOwnPost(ctx, id);

  if (!post.coverImage) return post;

  const cleared = await prisma.blogPost.update({
    where: { id: post.id },
    data: { coverImage: null },
    select: postManageSelect,
  });

  await deleteStoredFile(post.coverImage);

  return cleared;
};

const uploadCover = async (
  ctx: SellerContext,
  id: string,
  file: Express.Multer.File
) => uploadOwnCover(sellerBlogOwner(ctx), id, file);

const removeCover = async (ctx: SellerContext, id: string) =>
  removeOwnCover(sellerBlogOwner(ctx), id);

const uploadPlatformCover = async (
  platformId: string,
  userId: string,
  id: string,
  file: Express.Multer.File
) => uploadOwnCover(platformBlogOwner(platformId, userId), id, file);

const removePlatformCover = async (
  platformId: string,
  userId: string,
  id: string
) => removeOwnCover(platformBlogOwner(platformId, userId), id);

/**
 * Published posts, newest first.
 *
 * `seller` filters by seller slug rather than nesting the path, because a
 * post's own URL is globally unique and deliberately says nothing about who
 * wrote it. The seller's identity rides along in the response instead.
 *
 * Without a seller filter the feed shows platform articles plus posts from
 * active sellers. A seller-filtered feed never includes platform articles.
 */
const listPublicPosts = async (query: PublicFeedQueryInput) => {
  const { skip, take, page, limit } = getPaginationParams(query);

  const visibility: Prisma.BlogPostWhereInput = query.seller
    ? {
        source: BlogPostSource.SELLER,
        seller: {
          sellerStatus: SellerStatus.ACTIVE,
          slug: query.seller,
        },
      }
    : {
        OR: [
          {
            source: BlogPostSource.SELLER,
            seller: { sellerStatus: SellerStatus.ACTIVE },
          },
          { source: BlogPostSource.PLATFORM },
        ],
      };

  const where: Prisma.BlogPostWhereInput = {
    status: BlogStatus.PUBLISHED,
    AND: [visibility],
    ...(query.tag ? { tags: { array_contains: [query.tag] } } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: "insensitive" } },
            { excerpt: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [posts, total] = await prisma.$transaction([
    prisma.blogPost.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }],
      skip,
      take,
      select: publicCardSelect,
    }),
    prisma.blogPost.count({ where }),
  ]);

  return { data: posts, ...buildPagination(total, page, limit) };
};

const getPublicPost = async (slug: string) => {
  const post = await prisma.blogPost.findFirst({
    where: {
      slug,
      status: BlogStatus.PUBLISHED,
      OR: [
        {
          source: BlogPostSource.SELLER,
          seller: { sellerStatus: SellerStatus.ACTIVE },
        },
        { source: BlogPostSource.PLATFORM },
      ],
    },
    select: publicDetailSelect,
  });

  if (!post) {
    throw new ApiError(404, "Blog post not found");
  }

  // Counting the view after the read means a slow counter can never delay the
  // page, and the response reports the post's view count including this hit
  // without a second round trip.
  await prisma.blogPost.update({
    where: { id: post.id },
    data: { viewsCount: { increment: 1 } },
  });

  return { ...post, viewsCount: post.viewsCount + 1 };
};

export {
  listMyPosts,
  getMyPost,
  createPost,
  updatePost,
  changePostStatus,
  archivePost,
  uploadCover,
  removeCover,
  listPlatformPosts,
  getPlatformPost,
  createPlatformPost,
  updatePlatformPost,
  changePlatformPostStatus,
  archivePlatformPost,
  uploadPlatformCover,
  removePlatformCover,
  listPublicPosts,
  getPublicPost,
};
