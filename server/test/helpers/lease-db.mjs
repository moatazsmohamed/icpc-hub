// Deliberately small, in-memory simulation of the PostgREST conditional UPDATE
// contract. It does not emulate PostgreSQL locks or measure database throughput.
export function createLeaseTestDb(rows = []) {
  const byId = new Map(rows.map((row) => [row.id, { ...row }]));
  let nextError = null;
  return {
    byId,
    failNext(error = new Error('simulated database outage')) { nextError = error; },
    from(table) {
      if (table !== 'submissions') throw new Error('Unexpected table: ' + table);
      return {
        update(values) {
          const predicates = [];
          const query = {
            eq(column, value) {
              predicates.push((row) => row[column] === value);
              return query;
            },
            or(condition) {
              const match = /^judged_at\.is\.null,judged_at\.lt\.(.+)$/.exec(condition);
              if (!match) throw new Error('Unexpected condition: ' + condition);
              predicates.push((row) => row.judged_at == null || Date.parse(row.judged_at) < Date.parse(match[1]));
              return query;
            },
            async select(columns) {
              if (columns !== 'id') throw new Error('Expected returned id');
              await Promise.resolve();
              if (nextError) {
                const error = nextError;
                nextError = null;
                return { data: null, error };
              }
              // Apply predicates and update in the same uninterrupted turn, as
              // one UPDATE statement would be applied by the database.
              const matched = [...byId.values()].filter((row) => predicates.every((test) => test(row)));
              for (const row of matched) Object.assign(row, values);
              return { data: matched.map(({ id }) => ({ id })), error: null };
            },
          };
          return query;
        },
      };
    },
  };
}
