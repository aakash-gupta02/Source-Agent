import { DatabaseType } from "@repo/db/enums";
import mysql from "mysql2/promise";
import type { DatabaseCredentials, MySqlDataSource } from "./data-source.types.js";

export const createMySqlDataSource = (
  credentials: DatabaseCredentials,
): MySqlDataSource => {
  const pool = "url" in credentials
    ? mysql.createPool(credentials.url)
    : mysql.createPool({
        host: credentials.host,
        port: credentials.port,
        database: credentials.database,
        user: credentials.username,
        password: credentials.password,
      });

  return {
    type: DatabaseType.MYSQL,
    pool,
  };
};