ALTER TYPE "reservations"."payment_status" ADD VALUE 'EXPIRED';--> statement-breakpoint
ALTER TABLE "reservations"."payment" ADD COLUMN "checkout_id" varchar(255);