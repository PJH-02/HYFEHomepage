import type { QueryResultRow } from "@neondatabase/serverless";

export type QueryResult<T extends QueryResultRow = QueryResultRow> = {
  rows: T[];
};

export type Queryable = {
  query<T extends QueryResultRow = QueryResultRow>(sql: string, values?: readonly unknown[]): Promise<QueryResult<T>>;
};

export type TransactionRunner = <T>(callback: (client: Queryable) => Promise<T>) => Promise<T>;
