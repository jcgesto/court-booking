ALTER TYPE "reservations"."payment_status" ADD VALUE 'REFUND_FAILED' BEFORE 'EXPIRED';--> statement-breakpoint
ALTER TABLE "reservations"."payment" ADD COLUMN "gateway_refund_id" varchar(255);