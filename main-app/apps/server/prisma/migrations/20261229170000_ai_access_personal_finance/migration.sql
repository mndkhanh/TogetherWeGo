-- AI photo scan: only for people granted access (each scan is a paid OpenAI call).
ALTER TABLE "users" ADD COLUMN "ai_access" BOOLEAN NOT NULL DEFAULT false;

-- CreateEnum
CREATE TYPE "PersonalEntryKind" AS ENUM ('income', 'expense');

-- CreateTable
CREATE TABLE "personal_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "PersonalEntryKind" NOT NULL,
    "amount" BIGINT NOT NULL,
    "currency" "Currency" NOT NULL,
    "category" TEXT NOT NULL,
    "note" TEXT,
    "occurred_on" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "personal_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "personal_entries_amount_check" CHECK ("amount" > 0)
);

-- CreateIndex
CREATE INDEX "personal_entries_user_id_occurred_on_idx" ON "personal_entries"("user_id", "occurred_on");

-- AddForeignKey
ALTER TABLE "personal_entries" ADD CONSTRAINT "personal_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
