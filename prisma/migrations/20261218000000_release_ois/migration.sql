-- What OIS knows about the flight of a release request, and the releases IDS holds for it there.
ALTER TABLE "ReleaseRequest" ADD COLUMN "ois" JSONB;
