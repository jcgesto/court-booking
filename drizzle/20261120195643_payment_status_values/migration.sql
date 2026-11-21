ALTER TABLE "reservations"."payment" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "reservations"."payment_status";--> statement-breakpoint
CREATE TYPE "reservations"."payment_status" AS ENUM('REGISTERED', 'COMPLETED', 'REFUND_REQUESTED', 'REFUND_CONFIRMED');--> statement-breakpoint
ALTER TABLE "reservations"."payment" ALTER COLUMN "status" SET DATA TYPE "reservations"."payment_status" USING "status"::"reservations"."payment_status";