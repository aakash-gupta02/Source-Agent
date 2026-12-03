import type { Pool as MySqlPool } from "mysql2/promise";
import type { Pool as PostgresPool } from "pg";
import { DatabaseType } from "@repo/db/enums";

export type UrlDatabaseCredentials = {
  url: string;
};

export type FieldsDatabaseCredentials = {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
};

export type DatabaseCredentials =
  | UrlDatabaseCredentials
  | FieldsDatabaseCredentials;

export interface PostgresDataSource {
  type: typeof DatabaseType.POSTGRESQL;
  pool: PostgresPool;
}

export interface MySqlDataSource {
  type: typeof DatabaseType.MYSQL;
  pool: MySqlPool;
}

export type DataSource = PostgresDataSource | MySqlDataSource;

export type DataSourceConfig =
  | {
      type: typeof DatabaseType.POSTGRESQL;
      credentials: DatabaseCredentials;
    }
  | {
      type: typeof DatabaseType.MYSQL;
      credentials: DatabaseCredentials;
    };
