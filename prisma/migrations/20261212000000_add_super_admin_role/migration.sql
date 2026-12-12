-- SUPER_ADMIN: a role that can only be granted or revoked directly in the
-- database. The app never writes it, and the trigger below rejects any change
-- that sets or clears it unless the session explicitly opts in:
--
--   BEGIN;
--   SET LOCAL app.allow_super_admin = 'on';
--   UPDATE "User" SET role = 'SUPER_ADMIN' WHERE email = '<email>';
--   COMMIT;
--
-- Placed before ADMIN so `ORDER BY role` lists super admins first.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN' BEFORE 'ADMIN';

CREATE OR REPLACE FUNCTION guard_super_admin_role() RETURNS trigger AS $$
DECLARE
  old_is_super boolean := false;
  new_is_super boolean := NEW.role::text = 'SUPER_ADMIN';
BEGIN
  IF TG_OP = 'UPDATE' THEN
    old_is_super := OLD.role::text = 'SUPER_ADMIN';
  END IF;

  IF old_is_super IS DISTINCT FROM new_is_super
     AND COALESCE(current_setting('app.allow_super_admin', true), '') <> 'on' THEN
    RAISE EXCEPTION 'SUPER_ADMIN role can only be changed with app.allow_super_admin = on'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS user_guard_super_admin_role ON "User";
CREATE TRIGGER user_guard_super_admin_role
  BEFORE INSERT OR UPDATE OF role ON "User"
  FOR EACH ROW EXECUTE FUNCTION guard_super_admin_role();
