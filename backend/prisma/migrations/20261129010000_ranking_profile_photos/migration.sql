BEGIN;

ALTER TABLE "ProfilePhoto"
    ADD COLUMN "rankingThumbnail" BYTEA,
    ADD CONSTRAINT "ProfilePhoto_rankingThumbnail_check" CHECK (octet_length("rankingThumbnail") BETWEEN 1 AND 8192);

CREATE FUNCTION "clear_ranking_photo_on_replace"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW."rankingThumbnail" := NULL;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "ProfilePhoto_clear_ranking_photo"
    BEFORE UPDATE OF "bytes" ON "ProfilePhoto"
    FOR EACH ROW EXECUTE FUNCTION "clear_ranking_photo_on_replace"();

COMMIT;
