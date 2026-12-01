CREATE TABLE "reservations"."reservation_access_token" (
	"reservation_uuid" uuid PRIMARY KEY,
	"token_hash" char(64) NOT NULL UNIQUE,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reservations"."reservation_access_token" ADD CONSTRAINT "reservation_access_token_reservation_uuid_reservation_uuid_fkey" FOREIGN KEY ("reservation_uuid") REFERENCES "reservations"."reservation"("uuid") ON DELETE CASCADE;