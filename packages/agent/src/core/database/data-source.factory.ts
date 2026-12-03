import { DatabaseType } from "@repo/db/enums";
import { createMySqlDataSource } from "./mysql.connection.js";
import { createPostgresDataSource } from "./postgres.connection.js";
import type { DataSource, DataSourceConfig } from "./data-source.types.js";

const buildPostgresConnectionString = (
  credentials: DataSourceConfig["credentials"],
) => {
  if ("url" in credentials) {
    return credentials.url;
  }

  return `postgresql://${encodeURIComponent(credentials.username)}:${encodeURIComponent(credentials.password)}@${credentials.host}:${credentials.port}/${credentials.database}`;
};

const assertNever = (value: never): never => {
  throw new Error(`Unsupported database type: ${String(value)}`);
};

export const createDataSource = (config: DataSourceConfig): DataSource => {
  switch (config.type) {
    case DatabaseType.POSTGRESQL:
      return createPostgresDataSource(
        buildPostgresConnectionString(config.credentials),
      );
    case DatabaseType.MYSQL:
      return createMySqlDataSource(config.credentials);
    default:
      return assertNever(config);
  }
};
