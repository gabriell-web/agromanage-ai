BEGIN;
CREATE TABLE "Season" (
  "farmId" TEXT NOT NULL REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "number" INTEGER NOT NULL CHECK ("number" > 0),
  "name" VARCHAR(80) NOT NULL,
  "crop" VARCHAR(80) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("farmId","number"),
  UNIQUE ("farmId","name")
);

LOCK TABLE "Farm" IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO "Season" ("farmId","number","name","crop","createdAt")
SELECT "id",1,'Safra inicial',"crop","createdAt" FROM "Farm";

CREATE FUNCTION public.agro_first_season() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public."Season" ("farmId","number","name","crop")
    VALUES (NEW."id",1,'Safra inicial',NEW."crop");
  RETURN NEW;
END;
$$;
CREATE TRIGGER agro_first_season AFTER INSERT ON "Farm"
FOR EACH ROW EXECUTE FUNCTION public.agro_first_season();
ALTER TABLE "Harvest" ADD COLUMN "seasonNo" INTEGER NOT NULL DEFAULT 1,
  ADD CONSTRAINT "Harvest_farmId_seasonNo_fkey" FOREIGN KEY ("farmId","seasonNo")
  REFERENCES "Season"("farmId","number") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Harvest_farmId_seasonNo_date_idx" ON "Harvest"("farmId","seasonNo","date");
ALTER TABLE "Movement" ADD COLUMN "seasonNo" INTEGER NOT NULL DEFAULT 1,
  ADD CONSTRAINT "Movement_farmId_seasonNo_fkey" FOREIGN KEY ("farmId","seasonNo")
  REFERENCES "Season"("farmId","number") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Movement_farmId_seasonNo_date_idx" ON "Movement"("farmId","seasonNo","date");
COMMIT;
