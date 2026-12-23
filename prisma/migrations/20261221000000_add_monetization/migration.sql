-- Monetization core schema

DO $$ BEGIN
  CREATE TYPE "TargetAudience" AS ENUM ('INDIVIDUAL', 'ORGANIZATION', 'ALL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'YEARLY', 'ONE_TIME');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'PAST_DUE', 'CANCELED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "AddOnCategory" AS ENUM ('LISTING', 'LEADS', 'TEAM', 'BOOST');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "AddOnSubscribedStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'CONSUMED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "PaymentPurpose" AS ENUM ('SUBSCRIPTION', 'ADD_ON');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'REFUNDED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "PaymentProvider" AS ENUM ('RAZORPAY', 'STRIPE', 'MANUAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "subscription_plans" (
  "id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "target" "TargetAudience" NOT NULL,
  "billing_cycle" "BillingCycle" NOT NULL,
  "price" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "limits" JSONB NOT NULL DEFAULT '{}',
  "features" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "add_ons" (
  "id" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "category" "AddOnCategory" NOT NULL,
  "applicable_to" "TargetAudience" NOT NULL DEFAULT 'ALL',
  "billing_cycle" "BillingCycle" NOT NULL DEFAULT 'ONE_TIME',
  "config" JSONB DEFAULT '{}',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "add_ons_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "add_on_options" (
  "id" UUID NOT NULL,
  "add_on_id" UUID NOT NULL,
  "label" TEXT,
  "price" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "quantity" INTEGER,
  "duration_days" INTEGER,
  "config" JSONB DEFAULT '{}',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "add_on_options_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "subscription_plan_subscribed" (
  "id" UUID NOT NULL,
  "seller_profile_id" UUID,
  "organization_id" UUID,
  "plan_id" UUID NOT NULL,
  "billing_cycle" "BillingCycle" NOT NULL,
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "current_period_start" TIMESTAMP(3) NOT NULL,
  "current_period_end" TIMESTAMP(3),
  "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
  "canceled_at" TIMESTAMP(3),
  "ended_at" TIMESTAMP(3),
  "auto_renew" BOOLEAN NOT NULL DEFAULT true,
  "created_by_user_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "subscription_plan_subscribed_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "add_on_subscribed" (
  "id" UUID NOT NULL,
  "seller_profile_id" UUID,
  "organization_id" UUID,
  "add_on_option_id" UUID NOT NULL,
  "target_entity_id" UUID,
  "total_quantity" INTEGER,
  "remaining_quantity" INTEGER,
  "start_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "end_date" TIMESTAMP(3),
  "status" "AddOnSubscribedStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_by_user_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "add_on_subscribed_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "payments" (
  "id" UUID NOT NULL,
  "seller_profile_id" UUID,
  "organization_id" UUID,
  "payer_user_id" UUID NOT NULL,
  "purpose" "PaymentPurpose" NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "plan_id" UUID,
  "add_on_option_id" UUID,
  "subscription_plan_subscribed_id" UUID,
  "add_on_subscribed_id" UUID,
  "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "coupon_code" TEXT,
  "invoice_number" TEXT,
  "invoice_url" TEXT,
  "customer_gstin" TEXT,
  "billing_address" JSONB,
  "provider" "PaymentProvider" NOT NULL,
  "provider_order_id" TEXT,
  "provider_payment_id" TEXT,
  "provider_signature" TEXT,
  "payment_method" TEXT,
  "receipt" TEXT,
  "idempotency_key" TEXT,
  "refund_amount" DECIMAL(12,2),
  "provider_refund_id" TEXT,
  "refund_reason" TEXT,
  "failure_code" TEXT,
  "failure_reason" TEXT,
  "metadata" JSONB DEFAULT '{}',
  "paid_at" TIMESTAMP(3),
  "failed_at" TIMESTAMP(3),
  "refunded_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "subscription_plans_code_key" ON "subscription_plans"("code");
CREATE INDEX IF NOT EXISTS "subscription_plans_target_is_active_idx" ON "subscription_plans"("target", "is_active");
CREATE INDEX IF NOT EXISTS "subscription_plans_billing_cycle_is_active_idx" ON "subscription_plans"("billing_cycle", "is_active");

CREATE UNIQUE INDEX IF NOT EXISTS "add_ons_code_key" ON "add_ons"("code");
CREATE INDEX IF NOT EXISTS "add_ons_category_is_active_idx" ON "add_ons"("category", "is_active");
CREATE INDEX IF NOT EXISTS "add_ons_applicable_to_is_active_idx" ON "add_ons"("applicable_to", "is_active");
CREATE INDEX IF NOT EXISTS "add_on_options_add_on_id_is_active_idx" ON "add_on_options"("add_on_id", "is_active");

CREATE INDEX IF NOT EXISTS "subscription_plan_subscribed_seller_profile_id_status_idx" ON "subscription_plan_subscribed"("seller_profile_id", "status");
CREATE INDEX IF NOT EXISTS "subscription_plan_subscribed_organization_id_status_idx" ON "subscription_plan_subscribed"("organization_id", "status");
CREATE INDEX IF NOT EXISTS "subscription_plan_subscribed_plan_id_idx" ON "subscription_plan_subscribed"("plan_id");
CREATE INDEX IF NOT EXISTS "subscription_plan_subscribed_status_idx" ON "subscription_plan_subscribed"("status");
CREATE INDEX IF NOT EXISTS "subscription_plan_subscribed_current_period_end_idx" ON "subscription_plan_subscribed"("current_period_end");
CREATE INDEX IF NOT EXISTS "subscription_plan_subscribed_created_by_user_id_idx" ON "subscription_plan_subscribed"("created_by_user_id");

CREATE INDEX IF NOT EXISTS "add_on_subscribed_seller_profile_id_status_idx" ON "add_on_subscribed"("seller_profile_id", "status");
CREATE INDEX IF NOT EXISTS "add_on_subscribed_organization_id_status_idx" ON "add_on_subscribed"("organization_id", "status");
CREATE INDEX IF NOT EXISTS "add_on_subscribed_target_entity_id_status_idx" ON "add_on_subscribed"("target_entity_id", "status");
CREATE INDEX IF NOT EXISTS "add_on_subscribed_end_date_status_idx" ON "add_on_subscribed"("end_date", "status");
CREATE INDEX IF NOT EXISTS "add_on_subscribed_created_by_user_id_idx" ON "add_on_subscribed"("created_by_user_id");

CREATE UNIQUE INDEX IF NOT EXISTS "payments_provider_provider_order_id_key" ON "payments"("provider", "provider_order_id");
CREATE UNIQUE INDEX IF NOT EXISTS "payments_provider_provider_payment_id_key" ON "payments"("provider", "provider_payment_id");
CREATE UNIQUE INDEX IF NOT EXISTS "payments_invoice_number_key" ON "payments"("invoice_number");
CREATE UNIQUE INDEX IF NOT EXISTS "payments_receipt_key" ON "payments"("receipt");
CREATE UNIQUE INDEX IF NOT EXISTS "payments_idempotency_key_key" ON "payments"("idempotency_key");
CREATE INDEX IF NOT EXISTS "payments_seller_profile_id_created_at_idx" ON "payments"("seller_profile_id", "created_at");
CREATE INDEX IF NOT EXISTS "payments_organization_id_created_at_idx" ON "payments"("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "payments_payer_user_id_idx" ON "payments"("payer_user_id");
CREATE INDEX IF NOT EXISTS "payments_status_created_at_idx" ON "payments"("status", "created_at");
CREATE INDEX IF NOT EXISTS "payments_plan_id_idx" ON "payments"("plan_id");
CREATE INDEX IF NOT EXISTS "payments_add_on_option_id_idx" ON "payments"("add_on_option_id");
CREATE INDEX IF NOT EXISTS "payments_subscription_plan_subscribed_id_idx" ON "payments"("subscription_plan_subscribed_id");
CREATE INDEX IF NOT EXISTS "payments_add_on_subscribed_id_idx" ON "payments"("add_on_subscribed_id");
CREATE INDEX IF NOT EXISTS "payments_invoice_number_idx" ON "payments"("invoice_number");

-- one active subscription per owner
CREATE UNIQUE INDEX IF NOT EXISTS "uq_active_sub_individual" ON "subscription_plan_subscribed"("seller_profile_id") WHERE "status" = 'ACTIVE' AND "seller_profile_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "uq_active_sub_org" ON "subscription_plan_subscribed"("organization_id") WHERE "status" = 'ACTIVE' AND "organization_id" IS NOT NULL;

-- owner XOR checks
DO $$ BEGIN
  ALTER TABLE "subscription_plan_subscribed" ADD CONSTRAINT "chk_sub_owner_xor" CHECK (("seller_profile_id" IS NOT NULL AND "organization_id" IS NULL) OR ("seller_profile_id" IS NULL AND "organization_id" IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "add_on_subscribed" ADD CONSTRAINT "chk_addon_sub_owner_xor" CHECK (("seller_profile_id" IS NOT NULL AND "organization_id" IS NULL) OR ("seller_profile_id" IS NULL AND "organization_id" IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "chk_payment_owner_xor" CHECK (("seller_profile_id" IS NOT NULL AND "organization_id" IS NULL) OR ("seller_profile_id" IS NULL AND "organization_id" IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- FKs
DO $$ BEGIN ALTER TABLE "add_on_options" ADD CONSTRAINT "add_on_options_add_on_id_fkey" FOREIGN KEY ("add_on_id") REFERENCES "add_ons"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE "subscription_plan_subscribed" ADD CONSTRAINT "subscription_plan_subscribed_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "subscription_plan_subscribed" ADD CONSTRAINT "subscription_plan_subscribed_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "subscription_plan_subscribed" ADD CONSTRAINT "subscription_plan_subscribed_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "subscription_plan_subscribed" ADD CONSTRAINT "subscription_plan_subscribed_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE "add_on_subscribed" ADD CONSTRAINT "add_on_subscribed_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "add_on_subscribed" ADD CONSTRAINT "add_on_subscribed_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "add_on_subscribed" ADD CONSTRAINT "add_on_subscribed_add_on_option_id_fkey" FOREIGN KEY ("add_on_option_id") REFERENCES "add_on_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "add_on_subscribed" ADD CONSTRAINT "add_on_subscribed_target_entity_id_fkey" FOREIGN KEY ("target_entity_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "add_on_subscribed" ADD CONSTRAINT "add_on_subscribed_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE "payments" ADD CONSTRAINT "payments_seller_profile_id_fkey" FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "payments" ADD CONSTRAINT "payments_payer_user_id_fkey" FOREIGN KEY ("payer_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "payments" ADD CONSTRAINT "payments_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "payments" ADD CONSTRAINT "payments_add_on_option_id_fkey" FOREIGN KEY ("add_on_option_id") REFERENCES "add_on_options"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "payments" ADD CONSTRAINT "payments_subscription_plan_subscribed_id_fkey" FOREIGN KEY ("subscription_plan_subscribed_id") REFERENCES "subscription_plan_subscribed"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "payments" ADD CONSTRAINT "payments_add_on_subscribed_id_fkey" FOREIGN KEY ("add_on_subscribed_id") REFERENCES "add_on_subscribed"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
