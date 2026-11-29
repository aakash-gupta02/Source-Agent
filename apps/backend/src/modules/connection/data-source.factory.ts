import { DatabaseType } from "@repo/db/enums";
import {
  createPostgresDataSource,
  type DataSource,
} from "@repo/agent";
import {
  buildPostgresConnectionString,
  type DatabaseCredentials,
} from "../../shared/utils/atabase/connectionString.js";

const assertNever = (value: never): never => {
  throw new Error(`Unsupported database type: ${String(value)}`);
};

export type DataSourceConfig = {
  type: typeof DatabaseType.POSTGRESQL;
  credentials: DatabaseCredentials;
};

export const createDataSource = (config: DataSourceConfig): DataSource => {
  switch (config.type) {
    case DatabaseType.POSTGRESQL:
      return createPostgresDataSource(
        buildPostgresConnectionString(config.credentials),
      );
    default:
      return assertNever(config.type);
  }
};
