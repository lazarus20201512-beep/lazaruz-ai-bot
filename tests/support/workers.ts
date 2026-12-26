import { DatabaseSync } from "node:sqlite";

/** Test double for the runtime's DurableObject base class. */
export class DurableObject {
  constructor(
    protected readonly ctx: DurableObjectState,
    protected readonly env: unknown,
  ) {}
}

/** Builds an object state backed by a real in-memory SQLite database. */
export function fakeState(): DurableObjectState {
  let database = new DatabaseSync(":memory:");
  const sql = {
    exec(query: string, ...params: (string | number)[]) {
      const rows = database.prepare(query).all(...params);
      return { toArray: () => rows, one: () => rows[0] };
    },
  };
  const storage = {
    sql,
    setAlarm: async () => undefined,
    deleteAll: async () => {
      database = new DatabaseSync(":memory:");
    },
  };
  return { storage } as unknown as DurableObjectState;
}
