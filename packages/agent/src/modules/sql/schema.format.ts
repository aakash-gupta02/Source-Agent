export const formatSchema = (
  rows: {
    table_name: string;
    column_name: string;
    data_type: string;
  }[],
  primaryKeys: {
    table_name: string;
    column_name: string;
  }[],
  foreignKeys: {
    table_name: string;
    column_name: string;
    foreign_table_name: string;
    foreign_column_name: string;
  }[],
) => {
  const tables = new Map<string, string[]>();

  const pkSet = new Set(
    primaryKeys.map((key) => `${key.table_name}.${key.column_name}`),
  );

  const fkMap = new Map(
    foreignKeys.map((key) => [
      `${key.table_name}.${key.column_name}`,
      `${key.foreign_table_name}.${key.foreign_column_name}`,
    ]),
  );

  for (const row of rows) {
    if (!tables.has(row.table_name)) {
      tables.set(row.table_name, []);
    }

    const key = `${row.table_name}.${row.column_name}`;

    let column = `  ${row.column_name}: ${row.data_type}`;

    if (pkSet.has(key)) {
      column += " [PK]";
    }

    const foreignKey = fkMap.get(key);

    if (foreignKey) {
      column += ` [FK → ${foreignKey}]`;
    }

    tables.get(row.table_name)!.push(column);
  }

  return [...tables.entries()]
    .map(([table, columns]) => `${table}\n${columns.join("\n")}`)
    .join("\n\n");
};
