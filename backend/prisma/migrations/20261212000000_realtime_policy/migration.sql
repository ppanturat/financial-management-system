-- Private realtime (D18, docs/api.md "Realtime").
-- A logged-in client (Supabase token from GET /realtime/token) may receive broadcasts
-- on its own topic user:<sub>, and on admins when app_role = ADMIN.
-- Select only: there is no insert policy, so clients cannot send. The backend sends
-- with the secret key, which bypasses RLS.
-- Skipped where the realtime schema does not exist (Prisma's shadow database).
DO $$
BEGIN
  IF to_regclass('realtime.messages') IS NULL THEN
    RAISE NOTICE 'realtime.messages not found; skipping the realtime policy';
    RETURN;
  END IF;

  DROP POLICY IF EXISTS "fms_receive_own_topics" ON realtime.messages;
  CREATE POLICY "fms_receive_own_topics"
    ON realtime.messages
    FOR SELECT
    TO authenticated
    USING (
      realtime.messages.extension = 'broadcast'
      AND (
        realtime.topic() = 'user:' || ((SELECT auth.jwt()) ->> 'sub')
        OR (
          realtime.topic() = 'admins'
          AND ((SELECT auth.jwt()) ->> 'app_role') = 'ADMIN'
        )
      )
    );
END
$$;
