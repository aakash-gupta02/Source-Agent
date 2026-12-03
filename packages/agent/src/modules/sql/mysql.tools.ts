import { tool } from "@langchain/core/tools";
import type { RowDataPacket } from "mysql2";
import type { Pool } from "mysql2/promise";
import z from "zod";
import { formatSchema } from "./schema.format.js";
import { ToolError, ToolResponse } from "./schema.js";

type TableNameRow = RowDataPacket & { table_name: string };
type ColumnRow = RowDataPacket & {
  table_name: string;
  column_name: string;
  data_type: string;
};
type PrimaryKeyRow = RowDataPacket & {
  table_name: string;
  column_name: string;
};
type ForeignKeyRow = RowDataPacket & {
  table_name: string;
  column_name: string;
  foreign_table_name: string;
  foreign_column_name: string;
};

const queryRows = async <T extends RowDataPacket>(
  pool: Pool,
  sql: string,
  values: unknown[] = [],
) => {
  const [rows] = await pool.query<T[]>(sql, values);
  return rows;
};

const errorResponse = (error: unknown, nextStep: string) => {
  const response: ToolError = {
    status: "error",
    code: "DATABASE_UNAVAILABLE",
    message: error instanceof Error ? error.message : String(error),
    nextStep,
  };

  return JSON.stringify(response);
};

const quoteIdentifier = (identifier: string) =>
  `\`${identifier.replaceAll("`", "``")}\``;

const readOnlyQueryError = (sql: string) => {
  const statements = sql
    .trim()
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);

  const query = statements[0] ?? "";
  const hasUnsafeReadClause =
    /\binto\b|\bfor\s+update\b|\block\s+in\s+share\s+mode\b/i.test(
      query,
    );

  if (
    statements.length !== 1 ||
    !/^select\b/i.test(query) ||
    hasUnsafeReadClause
  ) {
    const response: ToolError = {
      status: "error",
      code: "INVALID_SQL",
      message: "Only a single read-only SELECT query is allowed for MySQL.",
      nextStep:
        "Rewrite the request as one SELECT query. MySQL write operations are not supported.",
    };

    return JSON.stringify(response);
  }
};

export const createMySqlTools = (pool: Pool) => {
  const tableExists = async (table: string) => {
    const rows = await queryRows<TableNameRow>(
      pool,
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = DATABASE()
         AND table_name = ?
         AND table_type = 'BASE TABLE'`,
      [table],
    );

    return rows.length > 0;
  };

  const getTables = tool(
    async () => {
      try {
        const rows = await queryRows<TableNameRow>(
          pool,
          `SELECT table_name
           FROM information_schema.tables
           WHERE table_schema = DATABASE()
             AND table_type = 'BASE TABLE'
           ORDER BY table_name`,
        );

        const response: ToolResponse = {
          status: "success",
          rowCount: rows.length,
          data: rows,
        };

        return JSON.stringify(response);
      } catch (error) {
        return errorResponse(error, "Check the MySQL connection and retry.");
      }
    },
    {
      name: "get_tables",
      description: "Get the names of all tables in the MySQL database.",
    },
  );

  const getSchema = tool(
    async () => {
      try {
        const [columns, primaryKeys, foreignKeys] = await Promise.all([
          queryRows<ColumnRow>(
            pool,
            `SELECT table_name, column_name, data_type
             FROM information_schema.columns
             WHERE table_schema = DATABASE()
             ORDER BY table_name, ordinal_position`,
          ),
          queryRows<PrimaryKeyRow>(
            pool,
            `SELECT table_name, column_name
             FROM information_schema.key_column_usage
             WHERE constraint_schema = DATABASE()
               AND constraint_name = 'PRIMARY'`,
          ),
          queryRows<ForeignKeyRow>(
            pool,
            `SELECT table_name, column_name,
                    referenced_table_name AS foreign_table_name,
                    referenced_column_name AS foreign_column_name
             FROM information_schema.key_column_usage
             WHERE constraint_schema = DATABASE()
               AND referenced_table_name IS NOT NULL`,
          ),
        ]);

        const response: ToolResponse = {
          status: "success",
          rowCount: columns.length,
          data: [{ schema: formatSchema(columns, primaryKeys, foreignKeys) }],
        };

        return JSON.stringify(response);
      } catch (error) {
        return errorResponse(error, "Check the MySQL connection and retry.");
      }
    },
    {
      name: "get_schema",
      description:
        "Get the tables, columns, data types, and relationships in the MySQL database.",
    },
  );

  const getTableSchema = tool(
    async ({ tables }) => {
      try {
        const placeholders = tables.map(() => "?").join(", ");
        const values = tables;
        const [columns, primaryKeys, foreignKeys] = await Promise.all([
          queryRows<ColumnRow>(
            pool,
            `SELECT table_name, column_name, data_type
             FROM information_schema.columns
             WHERE table_schema = DATABASE()
               AND table_name IN (${placeholders})
             ORDER BY table_name, ordinal_position`,
            values,
          ),
          queryRows<PrimaryKeyRow>(
            pool,
            `SELECT table_name, column_name
             FROM information_schema.key_column_usage
             WHERE constraint_schema = DATABASE()
               AND constraint_name = 'PRIMARY'
               AND table_name IN (${placeholders})`,
            values,
          ),
          queryRows<ForeignKeyRow>(
            pool,
            `SELECT table_name, column_name,
                    referenced_table_name AS foreign_table_name,
                    referenced_column_name AS foreign_column_name
             FROM information_schema.key_column_usage
             WHERE constraint_schema = DATABASE()
               AND referenced_table_name IS NOT NULL
               AND table_name IN (${placeholders})`,
            values,
          ),
        ]);

        const response: ToolResponse = {
          status: "success",
          rowCount: columns.length,
          data: [{ schema: formatSchema(columns, primaryKeys, foreignKeys) }],
        };

        return JSON.stringify(response);
      } catch (error) {
        return errorResponse(error, "Check the requested tables and retry.");
      }
    },
    {
      name: "get_table_schema",
      description:
        "Get selected MySQL tables' columns, data types, primary keys, and foreign key relationships.",
      schema: z.object({
        tables: z
          .array(z.string())
          .min(1)
          .describe("The names of the tables to inspect."),
      }),
    },
  );

  const getTableSample = tool(
    async ({ table, limit }) => {
      try {
        if (!(await tableExists(table))) {
          const error: ToolError = {
            status: "error",
            code: "INVALID_TABLE",
            message: `Invalid table: ${table}`,
            nextStep: "Use get_tables to select an existing table.",
          };

          return JSON.stringify(error);
        }

        const [rows] = await pool.query(
          `SELECT * FROM ${quoteIdentifier(table)} LIMIT ?`,
          [limit],
        );
        const data = rows as RowDataPacket[];
        const response: ToolResponse = {
          status: "success",
          rowCount: data.length,
          data,
        };

        return JSON.stringify(response);
      } catch (error) {
        return errorResponse(error, "Check the MySQL connection and table.");
      }
    },
    {
      name: "get_table_sample",
      description:
        "Get a small sample of rows from a MySQL table to understand actual data values.",
      schema: z.object({
        table: z.string().describe("The name of the table to inspect."),
        limit: z.number().int().min(1).max(10).default(5),
      }),
    },
  );

  const getColumnValues = tool(
    async ({ table, column }) => {
      try {
        const columns = await queryRows<ColumnRow>(
          pool,
          `SELECT table_name, column_name, data_type
           FROM information_schema.columns
           WHERE table_schema = DATABASE()
             AND table_name = ?
             AND column_name = ?`,
          [table, column],
        );

        if (columns.length === 0) {
          const error: ToolError = {
            status: "error",
            code: "INVALID_COLUMN",
            message: `Invalid table or column: ${table}.${column}`,
            nextStep: "Use get_table_schema to select an existing column.",
          };

          return JSON.stringify(error);
        }

        const [rows] = await pool.query(
          `SELECT DISTINCT ${quoteIdentifier(column)}
           FROM ${quoteIdentifier(table)}
           WHERE ${quoteIdentifier(column)} IS NOT NULL
           ORDER BY ${quoteIdentifier(column)}`,
        );
        const data = rows as RowDataPacket[];
        const response: ToolResponse = {
          status: "success",
          rowCount: data.length,
          data,
        };

        return JSON.stringify(response);
      } catch (error) {
        return errorResponse(error, "Check the MySQL connection and column.");
      }
    },
    {
      name: "get_column_values",
      description:
        "Get distinct non-null values from a specific column in a MySQL table.",
      schema: z.object({
        table: z.string().describe("The MySQL table name."),
        column: z.string().describe("The column name to inspect."),
      }),
    },
  );

  const executeSql = tool(
    async ({ sql }) => {
      const validationError = readOnlyQueryError(sql);
      if (validationError) return validationError;

      try {
        const [rows] = await pool.query(sql);
        const data = rows as RowDataPacket[];
        const maxRows = 3;

        if (data.length > maxRows) {
          const error: ToolError = {
            status: "error",
            code: "RESULT_TOO_LARGE",
            message: `Query returned more than ${maxRows} rows.`,
            nextStep: "Ask the user to narrow the query or add filters/limits.",
          };

          return JSON.stringify(error);
        }

        const response: ToolResponse = {
          status: "success",
          rowCount: data.length,
          data,
        };

        return JSON.stringify(response);
      } catch (error) {
        return errorResponse(
          error,
          "Check the MySQL error and correct the SELECT query if necessary.",
        );
      }
    },
    {
      name: "execute_sql",
      description:
        "Execute a single read-only MySQL SELECT query. MySQL writes are not supported.",
      schema: z.object({
        sql: z.string().describe("A valid MySQL SELECT query."),
      }),
    },
  );

  return [
    getSchema,
    getTables,
    getTableSchema,
    getTableSample,
    getColumnValues,
    executeSql,
  ];
};
