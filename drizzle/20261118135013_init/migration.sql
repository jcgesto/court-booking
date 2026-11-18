CREATE SCHEMA "reservations";
--> statement-breakpoint
CREATE TYPE "reservations"."sport" AS ENUM('TENNIS', 'PADEL');--> statement-breakpoint
CREATE TYPE "reservations"."reservation_status" AS ENUM('PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "reservations"."court" (
	"uuid" uuid PRIMARY KEY,
	"name" varchar(255) NOT NULL UNIQUE,
	"sport" "reservations"."sport" NOT NULL,
	"operating_intervals" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservations"."reservation" (
	"uuid" uuid PRIMARY KEY,
	"start_time" timestamp NOT NULL,
	"end_time" timestamp NOT NULL,
	"status" "reservations"."reservation_status" NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"court_uuid" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservations"."customer" (
	"uuid" uuid PRIMARY KEY,
	"reservation_uuid" uuid NOT NULL UNIQUE,
	"full_name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"phone_number" varchar(20) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "reservation_court_uuid_idx" ON "reservations"."reservation" ("court_uuid");--> statement-breakpoint
ALTER TABLE "reservations"."reservation" ADD CONSTRAINT "reservation_court_uuid_court_uuid_fkey" FOREIGN KEY ("court_uuid") REFERENCES "reservations"."court"("uuid");--> statement-breakpoint
ALTER TABLE "reservations"."customer" ADD CONSTRAINT "customer_reservation_uuid_reservation_uuid_fkey" FOREIGN KEY ("reservation_uuid") REFERENCES "reservations"."reservation"("uuid") ON DELETE CASCADE;