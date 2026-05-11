import fs from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { app } from 'electron';
import initSqlJs from 'sql.js';

type SqlValue = string | number | Uint8Array | null;
type SqlParams = SqlValue[];
type DbRow = Record<string, unknown>;

interface SqlJsStatement {
  bind(params: SqlParams): boolean;
  step(): boolean;
  getAsObject(): DbRow;
  free(): void;
}

interface SqlJsDatabase {
  run(sql: string, params?: SqlParams): void;
  exec(sql: string): unknown;
  prepare(sql: string): SqlJsStatement;
  export(): Uint8Array;
}

interface SqlJsStatic {
  Database: new (data?: Uint8Array) => SqlJsDatabase;
}

interface PreparedStatement {
  all(...params: SqlParams): DbRow[];
  get(...params: SqlParams): DbRow | undefined;
  run(...params: SqlParams): void;
}

interface AppDatabase {
  exec(sql: string): void;
  pragma(sql: string): void;
  prepare(sql: string): PreparedStatement;
}

const nodeRequire = createRequire(__filename);

function isWriteSql(sql: string): boolean {
  const trimmed = sql.trimStart().toLowerCase();
  const writePrefixes = [
    'insert',
    'update',
    'delete',
    'replace',
    'create',
    'alter',
    'drop',
    'pragma',
    'vacuum',
    'reindex',
  ];
  return writePrefixes.some((prefix) => trimmed.startsWith(prefix));
}

let db: SqlJsDatabase | null = null;
let databasePath = '';

export async function initDb(): Promise<void> {
  if (db) return;

  const wasmPath = nodeRequire.resolve('sql.js/dist/sql-wasm.wasm');
  const SQL = (await initSqlJs({
    locateFile: () => wasmPath,
  })) as SqlJsStatic;

  databasePath = join(app.getPath('userData'), 'hardware-error-log.db');
  if (fs.existsSync(databasePath)) {
    db = new SQL.Database(fs.readFileSync(databasePath));
  } else {
    db = new SQL.Database();
  }

  initTables();
  migrateUuidColumns();
  saveDb();
}

export function getDb(): AppDatabase {
  if (!db) {
    throw new Error('数据库尚未初始化');
  }

  return {
    exec(sql: string) {
      db!.exec(sql);
      saveDb();
    },
    pragma(sql: string) {
      db!.exec(`PRAGMA ${sql}`);
      saveDb();
    },
    prepare(sql: string) {
      return {
        all(...params: SqlParams) {
          const statement = db!.prepare(sql);
          const rows: DbRow[] = [];
          let succeeded = false;
          try {
            statement.bind(params);
            while (statement.step()) {
              rows.push(statement.getAsObject());
            }
            succeeded = true;
            return rows;
          } finally {
            statement.free();
            if (succeeded && isWriteSql(sql)) {
              saveDb();
            }
          }
        },
        get(...params: SqlParams) {
          return this.all(...params)[0];
        },
        run(...params: SqlParams) {
          db!.run(sql, params);
          saveDb();
        },
      };
    },
  };
}

function initTables(): void {
  const database = getDb();

  database.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#3b82f6',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mistake_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT,
      project_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'schematic',
      severity TEXT NOT NULL DEFAULT 'medium',
      symptom TEXT NOT NULL DEFAULT '',
      reproduction TEXT NOT NULL DEFAULT '',
      root_cause TEXT NOT NULL DEFAULT '',
      fix TEXT NOT NULL DEFAULT '',
      lesson TEXT NOT NULL DEFAULT '',
      prevention TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT,
      mistake_id INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      instrument TEXT NOT NULL DEFAULT '',
      setup TEXT NOT NULL DEFAULT '',
      environment TEXT NOT NULL DEFAULT '',
      expected TEXT NOT NULL DEFAULT '',
      actual TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (mistake_id) REFERENCES mistake_cards(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ai_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT,
      mistake_id INTEGER NOT NULL UNIQUE,
      summary TEXT NOT NULL DEFAULT '',
      lesson TEXT NOT NULL DEFAULT '',
      prevention_checklist TEXT NOT NULL DEFAULT '[]',
      risk_tags TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (mistake_id) REFERENCES mistake_cards(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      base_url TEXT NOT NULL DEFAULT 'https://api.openai.com/v1',
      model TEXT NOT NULL DEFAULT 'gpt-4o-mini',
      temperature REAL NOT NULL DEFAULT 0.7
    );

    CREATE TABLE IF NOT EXISTS knowledge_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uuid TEXT,
      mistake_id INTEGER NOT NULL UNIQUE,
      title TEXT NOT NULL DEFAULT '',
      problem_pattern TEXT NOT NULL DEFAULT '',
      root_cause_pattern TEXT NOT NULL DEFAULT '',
      lesson TEXT NOT NULL DEFAULT '',
      checklist TEXT NOT NULL DEFAULT '[]',
      tags TEXT NOT NULL DEFAULT '',
      stage TEXT NOT NULL DEFAULT 'schematic',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (mistake_id) REFERENCES mistake_cards(id) ON DELETE CASCADE
    );

    INSERT OR IGNORE INTO settings (id, base_url, model, temperature) VALUES (1, 'https://api.openai.com/v1', 'gpt-4o-mini', 0.7);
  `);

  migrateAttachmentsColumns();
}

function migrateAttachmentsColumns(): void {
  const database = getDb();
  try {
    const columns = database.prepare("PRAGMA table_info(attachments)").all() as Record<string, unknown>[];
    const colNames = new Set(columns.map((c) => String(c.name)));
    const missingCols = [
      { name: 'note', type: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'instrument', type: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'setup', type: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'environment', type: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'expected', type: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'actual', type: 'TEXT NOT NULL DEFAULT \'\'' },
    ];
    for (const col of missingCols) {
      if (!colNames.has(col.name)) {
        database.exec(`ALTER TABLE attachments ADD COLUMN ${col.name} ${col.type}`);
      }
    }
  } catch {
    // PRAGMA may fail in some sql.js versions; ignore and rely on CREATE TABLE for new databases
  }
}

function migrateUuidColumns(): void {
  const database = getDb();
  const tables = ['projects', 'mistake_cards', 'attachments', 'ai_summaries', 'knowledge_entries'];
  for (const table of tables) {
    try {
      const columns = database.prepare(`PRAGMA table_info(${table})`).all() as Record<string, unknown>[];
      const colNames = new Set(columns.map((c) => String(c.name)));
      if (!colNames.has('uuid')) {
        database.exec(`ALTER TABLE ${table} ADD COLUMN uuid TEXT`);
      }
      // Backfill empty uuids
      const rows = database.prepare(`SELECT id FROM ${table} WHERE uuid IS NULL OR uuid = ''`).all() as { id: number }[];
      for (const row of rows) {
        database.prepare(`UPDATE ${table} SET uuid = ? WHERE id = ?`).run(randomUUID(), row.id);
      }
    } catch {
      // Ignore migration errors for safety
    }
  }
}

export function seedDemoData(): void {
  const database = getDb();
  const count = database.prepare('SELECT COUNT(*) as c FROM projects').get() as { c: number };
  if (count.c > 0) return;

  const insertProject = database.prepare(
    'INSERT INTO projects (uuid, name, description, color) VALUES (?, ?, ?, ?) RETURNING *'
  );
  const insertMistake = database.prepare(
    `INSERT INTO mistake_cards
     (uuid, project_id, title, stage, severity, symptom, reproduction, root_cause, fix, lesson, prevention, tags, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
  );

  const proj = insertProject.get(randomUUID(), 'Demo: 电源模块设计', '示例项目，展示像素错题本功能', '#ef4444') as Record<string, unknown>;
  const projectId = proj.id as number;

  insertMistake.run(
    randomUUID(),
    projectId,
    '上电前未复核反馈电阻导致输出电压偏高',
    'power_on',
    'high',
    'DC-DC 输出电压比设计值高 15%，负载发热异常',
    '每次上电必现，空载和带载均偏高',
    '分压电阻 R1/R2 实际焊接值与设计值颠倒，导致反馈点电压错误',
    '更换为正确阻值的 1% 精度电阻，重新校准输出',
    '上电前必须对照 BOM 和原理图复核反馈网络阻值，并用万用表实测关键阻值',
    '在电源上电检查表中增加反馈分压电阻实测项',
    '电源,DC-DC,反馈电阻',
    'learned'
  );

  insertMistake.run(
    randomUUID(),
    projectId,
    '示波器地线过长导致开关节点振铃误判',
    'debug',
    'medium',
    '测得开关节点振铃超过 30V，怀疑 MOS 管选型不当',
    '使用标准示波器探头地线夹测量，每次都能复现',
    '示波器探头地线过长形成环路，引入感性尖峰，实际振铃远小于测量值',
    '使用接地弹簧或专用电源环路探头重新测量，振铃在正常范围',
    '高频开关测量必须使用最短地线，优先使用接地弹簧；长地线会引入虚假振铃',
    '制定高频测量规范，探头旁常备接地弹簧',
    '示波器,测量,振铃',
    'learned'
  );
}

function saveDb(): void {
  if (!db || !databasePath) return;

  fs.mkdirSync(dirname(databasePath), { recursive: true });
  fs.writeFileSync(databasePath, Buffer.from(db.export()));
}
