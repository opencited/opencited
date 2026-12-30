-- The Perplexity engine was removed from the code. Finished runs keep their
-- provider value, so the run history stays readable.

-- Nothing processes these runs any more, so close them instead of leaving them pending.
UPDATE "prompt_query_crawl"
SET "status" = 'failed',
    "error" = 'Skipped: Perplexity is no longer supported.',
    "completed_at" = now(),
    "updated_at" = now()
WHERE "provider" = 'perplexity' AND "status" IN ('pending', 'running');
--> statement-breakpoint
DELETE FROM "answer_engine" WHERE "key" = 'perplexity';
