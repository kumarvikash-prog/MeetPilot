-- Run this FIRST, before drizzle-kit generate, using the DIRECT connection.
-- Neon: paste in SQL Editor or via psql with DATABASE_URL_DIRECT.
--
-- This is not managed by Drizzle Kit; it must be applied manually once.

CREATE EXTENSION IF NOT EXISTS vector;
