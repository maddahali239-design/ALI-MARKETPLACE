CREATE TYPE "AiCreditPeriod" AS ENUM ('ONE_TIME', 'MONTHLY');

ALTER TABLE "SubscriptionPlan"
ADD COLUMN "aiCredits" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "aiCreditsPeriod" "AiCreditPeriod" NOT NULL DEFAULT 'MONTHLY';

UPDATE "SubscriptionPlan"
SET "aiCredits" = CASE "name"
  WHEN 'Basic' THEN 15
  WHEN 'Standard' THEN 250
  WHEN 'Growth' THEN 1000
  WHEN 'Scale' THEN 3000
  ELSE 0
END,
"aiCreditsPeriod" = CASE WHEN "name" = 'Basic' THEN 'ONE_TIME'::"AiCreditPeriod" ELSE 'MONTHLY'::"AiCreditPeriod" END;
