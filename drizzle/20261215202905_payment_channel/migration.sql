CREATE TYPE "reservations"."payment_channel" AS ENUM('ONLINE', 'DESK');--> statement-breakpoint
-- Every payment stored so far was made online. The default only fills the existing rows: the column has none in the schema.
ALTER TABLE "reservations"."payment" ADD COLUMN "channel" "reservations"."payment_channel" NOT NULL DEFAULT 'ONLINE';--> statement-breakpoint
ALTER TABLE "reservations"."payment" ALTER COLUMN "channel" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "reservations"."reservation" ALTER COLUMN "expires_at" DROP NOT NULL;
