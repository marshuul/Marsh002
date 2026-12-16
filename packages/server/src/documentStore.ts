import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";

/**
 * A small document database on top of SQLite: JSON documents addressed by slash-separated paths,
 * with serialized read-modify-write transactions. The usage ledger, rate limits and memories are
 * written against this interface.
 */
export type DocumentData = Record<string, unknown>;

const UNION = Symbol("arrayUnion");
interface ArrayUnion {
  [UNION]: unknown[];
}

/** In `update`, appends values to an existing array field instead of replacing it. */
export function arrayUnion(...values: unknown[]): ArrayUnion {
  return { [UNION]: values };
}

function isArrayUnion(value: unknown): value is ArrayUnion {
  return typeof value === "object" && value !== null && UNION in value;
}

function mergeFields(current: DocumentData, changes: DocumentData): DocumentData {
  const next = { ...current };
  for (const [key, value] of Object.entries(changes)) {
    if (isArrayUnion(value)) {
      const existing = Array.isArray(next[key]) ? (next[key] as unknown[]) : [];
      const seen = new Set(existing.map((item) => JSON.stringify(item)));
      next[key] = [...existing, ...value[UNION].filter((item) => !seen.has(JSON.stringify(item)))];
    } else next[key] = value;
  }
  return next;
}

export class DocumentSnapshot {
  constructor(
    readonly ref: DocumentReference,
    private readonly value: DocumentData | undefined,
  ) {}
  get id(): string {
    return this.ref.id;
  }
  get exists(): boolean {
    return this.value !== undefined;
  }
  data(): DocumentData | undefined {
    return this.value;
  }
  get(field: string): unknown {
    return this.value?.[field];
  }
}

export class DocumentReference {
  readonly id: string;
  constructor(
    private readonly store: DocumentStore,
    readonly path: string,
  ) {
    const segments = path.split("/");
    if (segments.length % 2 !== 0 || segments.some((segment) => !segment))
      throw new Error(`Invalid document path: ${path}`);
    this.id = segments.at(-1) as string;
  }
  async get(): Promise<DocumentSnapshot> {
    return this.store.read(this);
  }
  set(data: DocumentData, options?: { merge?: boolean }): Promise<void> {
    return this.store.runTransaction(async (transaction) => {
      transaction.set(this, data, options);
    });
  }
  delete(): Promise<void> {
    return this.store.runTransaction(async (transaction) => {
      transaction.delete(this);
    });
  }
}

/** Reads see the state before the transaction; writes are applied together when the callback resolves. */
export class Transaction {
  private readonly writes: (() => void)[] = [];
  constructor(private readonly store: DocumentStore) {}
  async get(ref: DocumentReference): Promise<DocumentSnapshot> {
    if (this.writes.length) throw new Error("Transactions must read before they write.");
    return this.store.read(ref);
  }
  set(ref: DocumentReference, data: DocumentData, options?: { merge?: boolean }): void {
    this.writes.push(() =>
      this.store.write(
        ref,
        options?.merge ? mergeFields(this.store.read(ref).data() ?? {}, data) : data,
      ),
    );
  }
  create(ref: DocumentReference, data: DocumentData): void {
    this.writes.push(() => {
      if (this.store.read(ref).exists) throw new Error(`Document already exists: ${ref.path}`);
      this.store.write(ref, data);
    });
  }
  update(ref: DocumentReference, changes: DocumentData): void {
    this.writes.push(() => {
      const current = this.store.read(ref).data();
      if (!current) throw new Error(`Document is missing: ${ref.path}`);
      this.store.write(ref, mergeFields(current, changes));
    });
  }
  delete(ref: DocumentReference): void {
    this.writes.push(() => this.store.remove(ref));
  }
  /** Called by the store only. */
  commit(): void {
    for (const write of this.writes) write();
  }
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS documents (
    path TEXT PRIMARY KEY,
    collection TEXT NOT NULL,
    data TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS documents_by_collection ON documents (collection);
  CREATE TABLE IF NOT EXISTS conversation_history (
    conversation_id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    messages_json TEXT,
    updated_at INTEGER NOT NULL DEFAULT 0,
    starred INTEGER NOT NULL DEFAULT 0,
    unread INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE TABLE IF NOT EXISTS images (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    data BLOB NOT NULL,
    created_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS images_by_conversation ON images (conversation_id);
  CREATE INDEX IF NOT EXISTS conversation_history_by_time ON conversation_history (updated_at DESC, conversation_id DESC);
`;

export class DocumentStore {
  readonly sqlite: Database.Database;
  private queue: Promise<unknown> = Promise.resolve();

  /** Use ":memory:" in tests. */
  constructor(file: string) {
    this.sqlite = new Database(file);
    this.sqlite.pragma("journal_mode = WAL");
    this.sqlite.pragma("busy_timeout = 5000");
    this.sqlite.exec(SCHEMA);
  }

  doc(path: string): DocumentReference {
    return new DocumentReference(this, path);
  }

  /** A reference with a generated id inside `collection`. */
  newDoc(collection: string): DocumentReference {
    return this.doc(`${collection}/${randomUUID()}`);
  }

  read(ref: DocumentReference): DocumentSnapshot {
    const row = this.sqlite.prepare("SELECT data FROM documents WHERE path = ?").get(ref.path) as
      | { data: string }
      | undefined;
    return new DocumentSnapshot(ref, row && (JSON.parse(row.data) as DocumentData));
  }

  write(ref: DocumentReference, data: DocumentData): void {
    this.sqlite
      .prepare(
        "INSERT INTO documents (path, collection, data) VALUES (?, ?, ?) ON CONFLICT (path) DO UPDATE SET data = excluded.data",
      )
      .run(ref.path, ref.path.slice(0, ref.path.lastIndexOf("/")), JSON.stringify(data));
  }

  remove(ref: DocumentReference): void {
    this.sqlite.prepare("DELETE FROM documents WHERE path = ?").run(ref.path);
  }

  /** Every document directly inside `collection`. */
  async list(collection: string): Promise<DocumentSnapshot[]> {
    const rows = this.sqlite
      .prepare("SELECT path, data FROM documents WHERE collection = ? ORDER BY path")
      .all(collection) as { path: string; data: string }[];
    return rows.map(
      (row) => new DocumentSnapshot(this.doc(row.path), JSON.parse(row.data) as DocumentData),
    );
  }

  /** Documents in `collection` whose `field` is one of `values`. */
  async findWhereIn(
    collection: string,
    field: string,
    values: readonly string[],
    limit: number,
  ): Promise<DocumentSnapshot[]> {
    if (!/^\w+$/.test(field)) throw new Error("Invalid field name.");
    const rows = this.sqlite
      .prepare(
        `SELECT path, data FROM documents WHERE collection = ? AND json_extract(data, '$.${field}') IN (${values.map(() => "?").join(", ")}) LIMIT ?`,
      )
      .all(collection, ...values, limit) as { path: string; data: string }[];
    return rows.map(
      (row) => new DocumentSnapshot(this.doc(row.path), JSON.parse(row.data) as DocumentData),
    );
  }

  /** Transactions run one at a time, so a read-modify-write can never lose another one's update. */
  runTransaction<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const transaction = new Transaction(this);
      const result = await work(transaction);
      this.sqlite.transaction(() => transaction.commit()).immediate();
      return result;
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  close(): void {
    this.sqlite.close();
  }
}
