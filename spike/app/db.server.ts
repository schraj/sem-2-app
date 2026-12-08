import { Kysely, PostgresDialect, type ColumnType, type Generated } from "kysely";
import pg from "pg";

// pg turns a `date` (OID 1082) into a JS Date at local midnight, which shifts the
// day in any zone west of the server. Keep it as the ISO string and parse it with
// Temporal.PlainDate instead.
pg.types.setTypeParser(1082, (v: string) => v);

interface SessionsTable {
  id: string;
  data: ColumnType<Record<string, unknown>, string, string>;
  expires_at: Date | null;
}
interface SeminarsTable {
  id: Generated<number>;
  title: string;
  date: string; // YYYY-MM-DD, see type parser above
  created_at: Generated<Date>;
}
interface BookingsTable {
  id: Generated<number>;
  seminar_id: number;
  user_name: string;
  created_at: Generated<Date>;
}
export interface Database {
  sessions: SessionsTable;
  seminars: SeminarsTable;
  bookings: BookingsTable;
}

export const db = new Kysely<Database>({
  dialect: new PostgresDialect({
    pool: new pg.Pool({
      connectionString:
        process.env.DATABASE_URL ?? "postgres://spike:spike@localhost:55433/spike",
      max: 5,
    }),
  }),
});
