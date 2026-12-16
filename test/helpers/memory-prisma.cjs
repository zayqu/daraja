// An in-memory stand-in for the Prisma `job` table, for full-lifecycle
// acceptance tests (test/system-acceptance.test.js). It evaluates the query
// shapes the scraper and admin queue actually send: equality (incl. null),
// equals/not/in/notIn/gte/gt/lt/lte/contains, mode "insensitive", OR/AND/NOT.
// It never touches a real database.

const isPlainObject = (value) => value && typeof value === "object" && !(value instanceof Date) && !Array.isArray(value);
const comparable = (value) => (value instanceof Date ? value.getTime() : value);

function fold(value, insensitive) {
  return insensitive && typeof value === "string" ? value.toLowerCase() : comparable(value);
}

function matchField(actual, condition) {
  if (!isPlainObject(condition)) {
    if (condition === null) return actual === null || actual === undefined;
    return comparable(actual) === comparable(condition);
  }
  const insensitive = condition.mode === "insensitive";
  for (const [op, expected] of Object.entries(condition)) {
    if (op === "mode") continue;
    const a = fold(actual, insensitive);
    const e = fold(expected, insensitive);
    if (op === "equals" && !(expected === null ? actual == null : a === e)) return false;
    if (op === "not") {
      if (isPlainObject(expected)) {
        if (matchField(actual, expected)) return false;
      } else if (expected === null ? actual == null : a === e) return false;
    }
    if (op === "in" && !expected.map((v) => fold(v, insensitive)).includes(a)) return false;
    if (op === "notIn" && expected.map((v) => fold(v, insensitive)).includes(a)) return false;
    if (op === "gte" && !(actual != null && a >= e)) return false;
    if (op === "gt" && !(actual != null && a > e)) return false;
    if (op === "lt" && !(actual != null && a < e)) return false;
    if (op === "lte" && !(actual != null && a <= e)) return false;
    if (op === "contains" && !(typeof a === "string" && a.includes(e))) return false;
  }
  return true;
}

function matches(row, where = {}) {
  for (const [key, condition] of Object.entries(where || {})) {
    if (key === "OR") {
      if (!condition.some((part) => matches(row, part))) return false;
    } else if (key === "AND") {
      if (!(Array.isArray(condition) ? condition : [condition]).every((part) => matches(row, part))) return false;
    } else if (key === "NOT") {
      if ((Array.isArray(condition) ? condition : [condition]).some((part) => matches(row, part))) return false;
    } else if (!matchField(row[key], condition)) {
      return false;
    }
  }
  return true;
}

function pick(row, select) {
  if (!select) return { ...row };
  return Object.fromEntries(Object.keys(select).filter((key) => select[key]).map((key) => [key, row[key] ?? null]));
}

function createMemoryPrisma(initial = []) {
  const rows = initial.map((row) => ({ ...row }));
  let next = rows.length + 1;
  const job = {
    async findFirst({ where, select } = {}) {
      const row = rows.find((entry) => matches(entry, where));
      return row ? pick(row, select) : null;
    },
    async findMany({ where, select, take } = {}) {
      const found = rows.filter((entry) => matches(entry, where)).map((row) => pick(row, select));
      return take ? found.slice(0, take) : found;
    },
    async count({ where } = {}) {
      return rows.filter((entry) => matches(entry, where)).length;
    },
    async create({ data, select } = {}) {
      if (data.slug && rows.some((entry) => entry.slug === data.slug)) {
        const error = new Error("Unique constraint failed on slug");
        error.code = "P2002";
        throw error;
      }
      const row = {
        id: `job-${next++}`,
        active: true,
        moderationStatus: "PUBLISHED",
        moderatedById: null,
        moderatedAt: null,
        moderationNote: null,
        adminEditedAt: null,
        listingExpiresAt: null,
        featured: false,
        featuredUntil: null,
        createdAt: new Date(),
        ...data,
      };
      rows.push(row);
      return pick(row, select);
    },
    async update({ where, data, select } = {}) {
      const row = rows.find((entry) => matches(entry, where));
      if (!row) throw new Error(`No job matches ${JSON.stringify(where)}`);
      Object.assign(row, data);
      return pick(row, select);
    },
    async updateMany({ where, data } = {}) {
      const found = rows.filter((entry) => matches(entry, where));
      for (const row of found) Object.assign(row, data);
      return { count: found.length };
    },
  };
  return { job, rows, matches };
}

module.exports = { createMemoryPrisma, matches };
