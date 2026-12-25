-- Rollback for 20261222140000_seeker_portfolio_items.sql
BEGIN;

DROP TABLE IF EXISTS public.seeker_portfolio_items;

COMMIT;
