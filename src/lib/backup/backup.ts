import { db } from "../db/database";

export const BACKUP_KIND = "simple-chatbot.backup";
export const BACKUP_VERSION = 1;

export type BackupErrorCode = "notJson" | "notBackup" | "unsupportedVersion" | "newerDatabase" | "badTable";

export class BackupError extends Error {
  constructor(public code: BackupErrorCode) {
    super(code);
    this.name = "BackupError";
  }
}

interface BackupFile {
  kind: typeof BACKUP_KIND;
  version: number;
  dbVersion: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
}

const BLOB_MARKER = "$blob";

interface EncodedBlob {
  [BLOB_MARKER]: string;
  type: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function encode(value: unknown): Promise<unknown> {
  if (value instanceof Blob) {
    const bytes = new Uint8Array(await value.arrayBuffer());
    const encoded: EncodedBlob = { [BLOB_MARKER]: toBase64(bytes), type: value.type };
    return encoded;
  }
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (const item of value) items.push(await encode(item));
    return items;
  }
  if (isRecord(value)) {
    const entries: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) entries[key] = await encode(item);
    return entries;
  }
  return value;
}

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (isRecord(value)) {
    if (typeof value[BLOB_MARKER] === "string") {
      const type = typeof value.type === "string" ? value.type : "";
      return new Blob([fromBase64(value[BLOB_MARKER])], { type });
    }
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item)]));
  }
  return value;
}

export async function createBackup(): Promise<string> {
  const tables: Record<string, unknown[]> = {};
  await db.transaction("r", db.tables, async () => {
    for (const table of db.tables) tables[table.name] = await table.toArray();
  });

  const encoded: Record<string, unknown[]> = {};
  for (const [name, rows] of Object.entries(tables)) {
    encoded[name] = (await encode(rows)) as unknown[];
  }

  const file: BackupFile = {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    dbVersion: db.verno,
    exportedAt: new Date().toISOString(),
    tables: encoded,
  };
  return JSON.stringify(file);
}

export function backupFileName(date: Date): string {
  return `simple-chatbot-backup-${date.toISOString().slice(0, 10)}.json`;
}

export async function restoreBackup(text: string): Promise<void> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("notJson");
  }

  if (!isRecord(data) || data.kind !== BACKUP_KIND || !isRecord(data.tables)) {
    throw new BackupError("notBackup");
  }
  if (data.version !== BACKUP_VERSION) throw new BackupError("unsupportedVersion");
  if (typeof data.dbVersion !== "number" || data.dbVersion > db.verno) {
    throw new BackupError("newerDatabase");
  }

  const known = new Set(db.tables.map((table) => table.name));
  const rowsByTable = new Map<string, unknown[]>();
  for (const [name, rows] of Object.entries(data.tables)) {
    if (!known.has(name) || !Array.isArray(rows)) throw new BackupError("badTable");
    rowsByTable.set(name, decode(rows) as unknown[]);
  }

  await db.transaction("rw", db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
      const rows = rowsByTable.get(table.name);
      if (rows?.length) await table.bulkAdd(rows);
    }
  });
}
