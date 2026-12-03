-- AlterTable
ALTER TABLE "blog_posts" ADD COLUMN "platform_id" UUID;

-- Backfill organization ownership for posts created before this migration
UPDATE "blog_posts" AS bp
SET "organization_id" = sp."organization_id"
FROM "seller_profiles" AS sp
WHERE bp."seller_id" = sp."id"
  AND bp."source" = 'SELLER'
  AND bp."organization_id" IS NULL
  AND sp."organization_id" IS NOT NULL;

-- Replace the source-owner check now that platform posts have their own owner
ALTER TABLE "blog_posts" DROP CONSTRAINT "blog_posts_source_seller_id_check";
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_source_owner_check"
CHECK (
  ("source" = 'SELLER' AND "seller_id" IS NOT NULL AND "platform_id" IS NULL)
  OR (
    "source" = 'PLATFORM'
    AND "seller_id" IS NULL
    AND "platform_id" IS NOT NULL
    AND "organization_id" IS NULL
  )
);

-- CreateIndex
CREATE INDEX "blog_posts_platform_id_status_idx" ON "blog_posts"("platform_id", "status");

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
