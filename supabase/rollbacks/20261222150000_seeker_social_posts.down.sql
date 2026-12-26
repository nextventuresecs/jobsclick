-- Rollback for 20261222150000_seeker_social_posts.sql
BEGIN;

DROP TABLE IF EXISTS public.seeker_social_posts;

COMMIT;
