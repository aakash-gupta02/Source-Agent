import { Pool } from "pg";
import { DatabaseType } from "@repo/db/enums";
import type { PostgresDataSource } from "./data-source.types.js";

export const createPostgresDataSource = (
  connectionString: string,
): PostgresDataSource => ({
  type: DatabaseType.POSTGRESQL,
  pool: new Pool({
    connectionString,
  }),
});
