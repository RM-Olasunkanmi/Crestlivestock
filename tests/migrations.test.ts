import { it, expect } from "vitest";
import { splitSql } from "../src/server/migrations";

it("splitSql treats a named dollar-quote tag as opaque until its own exact tag recurs, including digits in the tag", () => {
  const sql = `DO $migration010$
DECLARE x boolean;
BEGIN
  EXECUTE 'select 1';
  EXECUTE $func$CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $body$
  BEGIN
    RETURN NEW;
  END $body$$func$;
END $migration010$;
SELECT 1;`;
  const statements = splitSql(sql);
  expect(statements).toHaveLength(2);
  expect(statements[0]).toContain("$migration010$");
  expect(statements[0].trim().endsWith("$migration010$")).toBe(true);
  expect(statements[1].trim()).toBe("SELECT 1");
});

it("splitSql still handles the plain bare-$$ style used by migrations 001-009", () => {
  const sql = `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.x = 'it''s fine' THEN RAISE EXCEPTION 'nope; still one statement'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER t BEFORE INSERT ON x FOR EACH ROW EXECUTE FUNCTION f();`;
  const statements = splitSql(sql);
  expect(statements).toHaveLength(2);
});

it("splitSql ignores semicolons and -- comments inside dollar-quoted bodies and single-quoted strings", () => {
  const sql = `INSERT INTO t(a) VALUES('a; -- not a comment');
DO $$ BEGIN PERFORM 1; -- real comment
END $$;`;
  const statements = splitSql(sql);
  expect(statements).toHaveLength(2);
});
