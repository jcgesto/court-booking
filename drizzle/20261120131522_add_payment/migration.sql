CREATE TYPE "reservations"."payment_status" AS ENUM('REQUESTED', 'CONFIRMED', 'REFUND_REQUESTED', 'REFUND_CONFIRMED');--> statement-breakpoint
CREATE TABLE "reservations"."payment" (
	"uuid" uuid PRIMARY KEY,
	"amount" integer NOT NULL,
	"status" "reservations"."payment_status" NOT NULL,
	"reservation_uuid" uuid NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reservations"."court" ADD COLUMN "cost_per_slot" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "reservations"."payment" ADD CONSTRAINT "payment_reservation_uuid_reservation_uuid_fkey" FOREIGN KEY ("reservation_uuid") REFERENCES "reservations"."reservation"("uuid") ON DELETE CASCADE;