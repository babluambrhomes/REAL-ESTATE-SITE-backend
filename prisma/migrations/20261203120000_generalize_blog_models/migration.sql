-- Rename blog enums
ALTER TYPE "SellerBlogInteractionType" RENAME TO "BlogInteractionType";

-- CreateEnum
CREATE TYPE "BlogPostSource" AS ENUM ('SELLER', 'PLATFORM');

-- RenameTables
ALTER TABLE "seller_blog_posts" RENAME TO "blog_posts";
ALTER TABLE "seller_blog_interactions" RENAME TO "blog_interactions";

-- RenameConstraints
ALTER INDEX "seller_blog_posts_pkey" RENAME TO "blog_posts_pkey";
ALTER INDEX "seller_blog_posts_slug_key" RENAME TO "blog_posts_slug_key";
ALTER INDEX "seller_blog_posts_seller_id_status_idx" RENAME TO "blog_posts_seller_id_status_idx";
ALTER INDEX "seller_blog_posts_author_id_idx" RENAME TO "blog_posts_author_id_idx";
ALTER INDEX "seller_blog_posts_slug_idx" RENAME TO "blog_posts_slug_idx";
ALTER INDEX "seller_blog_posts_published_at_idx" RENAME TO "blog_posts_published_at_idx";
ALTER TABLE "blog_posts" RENAME CONSTRAINT "seller_blog_posts_seller_id_fkey" TO "blog_posts_seller_id_fkey";
ALTER TABLE "blog_posts" RENAME CONSTRAINT "seller_blog_posts_author_id_fkey" TO "blog_posts_author_id_fkey";

ALTER INDEX "seller_blog_interactions_pkey" RENAME TO "blog_interactions_pkey";
ALTER INDEX "seller_blog_interactions_reaction_key_key" RENAME TO "blog_interactions_reaction_key_key";
ALTER INDEX "seller_blog_interactions_blog_post_id_type_idx" RENAME TO "blog_interactions_blog_post_id_type_idx";
ALTER INDEX "seller_blog_interactions_parent_id_idx" RENAME TO "blog_interactions_parent_id_idx";
ALTER TABLE "blog_interactions" RENAME CONSTRAINT "seller_blog_interactions_blog_post_id_fkey" TO "blog_interactions_blog_post_id_fkey";
ALTER TABLE "blog_interactions" RENAME CONSTRAINT "seller_blog_interactions_user_id_fkey" TO "blog_interactions_user_id_fkey";
ALTER TABLE "blog_interactions" RENAME CONSTRAINT "seller_blog_interactions_parent_id_fkey" TO "blog_interactions_parent_id_fkey";

-- AlterTable
ALTER TABLE "blog_posts" ADD COLUMN "source" "BlogPostSource" NOT NULL DEFAULT 'SELLER';
ALTER TABLE "blog_posts" ADD COLUMN "organization_id" UUID;
ALTER TABLE "blog_posts" ALTER COLUMN "seller_id" DROP NOT NULL;

-- AddCheckConstraint
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_source_seller_id_check"
CHECK (
  ("source" = 'SELLER' AND "seller_id" IS NOT NULL)
  OR ("source" = 'PLATFORM' AND "seller_id" IS NULL)
);

-- CreateIndex
CREATE INDEX "blog_posts_organization_id_status_idx" ON "blog_posts"("organization_id", "status");
CREATE INDEX "blog_posts_source_status_published_at_idx" ON "blog_posts"("source", "status", "published_at");

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
