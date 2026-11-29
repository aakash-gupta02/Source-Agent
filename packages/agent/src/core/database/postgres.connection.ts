import { Pool } from "pg";
import { DatabaseType } from "@repo/db/enums";

export interface PostgresDataSource {
  type: typeof DatabaseType.POSTGRESQL;
  pool: Pool;
}

export type DataSource = PostgresDataSource;

export const createPostgresDataSource = (
  connectionString: string,
): PostgresDataSource => ({
  type: DatabaseType.POSTGRESQL,
  pool: new Pool({
    connectionString,
  }),
});
