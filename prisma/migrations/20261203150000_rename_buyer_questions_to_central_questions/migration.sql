-- Rename model: BuyerQuestion → CentralQuestion (multi-type sawal-jawaab hub)
-- Data-preserving: existing buyer→seller rows stay, default type BUYER_SELLER.

-- 1. Rename status enum and add the type discriminator
ALTER TYPE "BuyerQuestionStatus" RENAME TO "CentralQuestionStatus";
CREATE TYPE "CentralQuestionType" AS ENUM ('BUYER_SELLER', 'SELLER_PLATFORM');

-- 2. Rename table (keeps all existing rows)
ALTER TABLE "buyer_questions" RENAME TO "central_questions";

-- 3. New columns
ALTER TABLE "central_questions" ADD COLUMN "type" "CentralQuestionType" NOT NULL DEFAULT 'BUYER_SELLER';
ALTER TABLE "central_questions" ADD COLUMN "platform_id" UUID;
ALTER TABLE "central_questions" ADD COLUMN "answered_by_user_id" UUID;

-- 4. Seller → Platform questions have no buyer
ALTER TABLE "central_questions" ALTER COLUMN "user_id" DROP NOT NULL;

-- 5. Rename primary key constraint
ALTER TABLE "central_questions" RENAME CONSTRAINT "buyer_questions_pkey" TO "central_questions_pkey";

-- 6. Rebuild indexes with canonical names
DROP INDEX IF EXISTS "buyer_questions_seller_id_status_created_at_idx";
DROP INDEX IF EXISTS "buyer_questions_user_id_created_at_idx";
DROP INDEX IF EXISTS "buyer_questions_property_id_idx";
DROP INDEX IF EXISTS "buyer_questions_assigned_to_member_id_status_idx";

CREATE INDEX "central_questions_type_status_created_at_idx" ON "central_questions"("type", "status", "created_at");
CREATE INDEX "central_questions_user_id_created_at_idx" ON "central_questions"("user_id", "created_at");
CREATE INDEX "central_questions_seller_id_status_created_at_idx" ON "central_questions"("seller_id", "status", "created_at");
CREATE INDEX "central_questions_platform_id_status_created_at_idx" ON "central_questions"("platform_id", "status", "created_at");
CREATE INDEX "central_questions_property_id_idx" ON "central_questions"("property_id");
CREATE INDEX "central_questions_assigned_to_member_id_status_idx" ON "central_questions"("assigned_to_member_id", "status");

-- 7. Rebuild foreign keys with canonical names
ALTER TABLE "central_questions" DROP CONSTRAINT IF EXISTS "buyer_questions_user_id_fkey";
ALTER TABLE "central_questions" DROP CONSTRAINT IF EXISTS "buyer_questions_seller_id_fkey";
ALTER TABLE "central_questions" DROP CONSTRAINT IF EXISTS "buyer_questions_property_id_fkey";
ALTER TABLE "central_questions" DROP CONSTRAINT IF EXISTS "buyer_questions_assigned_to_member_id_fkey";

ALTER TABLE "central_questions" ADD CONSTRAINT "central_questions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "central_questions" ADD CONSTRAINT "central_questions_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "central_questions" ADD CONSTRAINT "central_questions_platform_id_fkey" FOREIGN KEY ("platform_id") REFERENCES "platforms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "central_questions" ADD CONSTRAINT "central_questions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "central_questions" ADD CONSTRAINT "central_questions_assigned_to_member_id_fkey" FOREIGN KEY ("assigned_to_member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "central_questions" ADD CONSTRAINT "central_questions_answered_by_user_id_fkey" FOREIGN KEY ("answered_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 8. Rename permission resource so existing role_permissions keep working
UPDATE "permissions" SET "resource" = 'centralQuestion' WHERE "resource" = 'buyerQuestion';
