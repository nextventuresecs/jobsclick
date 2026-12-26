import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../supabase/migrations');

interface ParsedFunction {
  name: string;
  file: string;
  header: string;
  body: string;
  fullSql: string;
}

function stripLineComments(sql: string): string {
  return sql
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith('--')) return '';
      return line;
    })
    .join('\n');
}

function parseLatestFunctions(): {
  functions: Map<string, ParsedFunction>;
  fullMigrationText: string;
} {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const functions = new Map<string, ParsedFunction>();
  const chunks: string[] = [];

  for (const file of files) {
    const raw = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    chunks.push(`-- FILE: ${file}\n${raw}`);
    const cleaned = stripLineComments(raw);

    // Track explicit DROPs (ignore overloaded-only drops if recreated right after in same file)
    const dropRegex = /DROP\s+FUNCTION\s+(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_."]+)/gi;

    // Track ALTER FUNCTION ... SET SCHEMA / RENAME TO
    const events: Array<
      | { index: number; kind: 'drop'; name: string }
      | { index: number; kind: 'create'; fn: ParsedFunction }
    > = [];

    for (const m of cleaned.matchAll(dropRegex)) {
      const normName = m[1]!.replace(/"/g, '').toLowerCase();
      const qualified = normName.includes('.') ? normName : `public.${normName}`;
      events.push({ index: m.index ?? 0, kind: 'drop', name: qualified });
    }

    // Parse dollar-quoted and SQL-standard RETURN function definitions precisely
    const fnStartRegex = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([a-zA-Z0-9_."]+)\s*\(/gi;
    for (const m of cleaned.matchAll(fnStartRegex)) {
      const start = m.index ?? 0;
      const rawName = m[1]!.replace(/"/g, '').toLowerCase();
      const qualified = rawName.includes('.') ? rawName : `public.${rawName}`;

      // Walk past matching closing ')' of argument list
      let depth = 0;
      let argsEnd = start + m[0].length - 1;
      for (let i = argsEnd; i < cleaned.length; i++) {
        if (cleaned[i] === '(') depth++;
        else if (cleaned[i] === ')') {
          depth--;
          if (depth === 0) {
            argsEnd = i;
            break;
          }
        }
      }

      const afterArgs = cleaned.slice(argsEnd + 1);
      const asMatch = afterArgs.match(/\bAS\s+(\$[a-zA-Z0-9_]*\$)/i);
      const returnMatch = afterArgs.match(/\bRETURN\s+/i);

      let header = '';
      let body = '';
      let fullSql = '';

      if (asMatch && (!returnMatch || (asMatch.index ?? Infinity) < (returnMatch.index ?? Infinity))) {
        const tag = asMatch[1]!;
        const bodyStart = argsEnd + 1 + (asMatch.index ?? 0) + asMatch[0].length;
        const bodyEnd = cleaned.indexOf(tag, bodyStart);
        if (bodyEnd === -1) continue;
        header = cleaned.slice(start, argsEnd + 1 + (asMatch.index ?? 0));
        body = cleaned.slice(bodyStart, bodyEnd);
        fullSql = cleaned.slice(start, bodyEnd + tag.length);
      } else if (returnMatch) {
        const bodyStart = argsEnd + 1 + (returnMatch.index ?? 0);
        const bodyEnd = cleaned.indexOf(';', bodyStart);
        if (bodyEnd === -1) continue;
        header = cleaned.slice(start, bodyStart);
        body = cleaned.slice(bodyStart, bodyEnd + 1);
        fullSql = cleaned.slice(start, bodyEnd + 1);
      } else {
        continue;
      }

      events.push({
        index: start,
        kind: 'create',
        fn: { name: qualified, file, header, body, fullSql },
      });
    }

    events.sort((a, b) => a.index - b.index);
    for (const ev of events) {
      if (ev.kind === 'drop') {
        functions.delete(ev.name);
      } else {
        functions.set(ev.fn.name, ev.fn);
      }
    }
  }

  return { functions, fullMigrationText: chunks.join('\n') };
}

describe('wallet writer migration contracts (CI static gate)', () => {
  it('ensures every active credit_ledgers writer is SECURITY DEFINER, pins search_path = "", and takes the canonical wallet advisory lock', () => {
    const { functions } = parseLatestFunctions();
    const writers: ParsedFunction[] = [];

    for (const fn of functions.values()) {
      if (/insert\s+into\s+(?:public\.)?credit_ledgers\b/i.test(fn.body)) {
        writers.push(fn);
      }
    }

    expect(writers.length).toBeGreaterThanOrEqual(7);

    const violations: string[] = [];
    for (const fn of writers) {
      if (!/security\s+definer/i.test(fn.header)) {
        violations.push(`${fn.name} (${fn.file}): missing SECURITY DEFINER`);
      }
      if (!/set\s+search_path\s*=\s*''/i.test(fn.header)) {
        violations.push(`${fn.name} (${fn.file}): missing SET search_path = ''`);
      }
      if (!/pg_advisory_xact_lock\s*\(\s*hashtextextended\s*\(/i.test(fn.body)) {
        violations.push(`${fn.name} (${fn.file}): missing pg_advisory_xact_lock(hashtextextended(...))`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('uses NULL-safe IS DISTINCT FROM checks for amount and currency in private_payments.settle_payment', () => {
    const { functions } = parseLatestFunctions();
    const settle = functions.get('private_payments.settle_payment');
    expect(settle).toBeDefined();
    expect(settle!.body).toMatch(/p_amount_paise\s+is\s+distinct\s+from\s+v_pay\.amount_paise/i);
    expect(settle!.body).toMatch(/p_currency\s+is\s+distinct\s+from\s+'INR'/i);
  });

  it('reads promotion price from credit_action_costs and rejects expiry overrun inside public.promote_job_with_ledger', () => {
    const { functions } = parseLatestFunctions();
    const promote = functions.get('public.promote_job_with_ledger');
    expect(promote).toBeDefined();
    expect(promote!.body).toMatch(/from\s+public\.credit_action_costs/i);
    expect(promote!.body).toMatch(/ACTION_COST_NOT_CONFIGURED/);
    expect(promote!.body).toMatch(/PRICE_MISMATCH/);
    expect(promote!.body).toMatch(/PROMOTION_EXCEEDS_EXPIRY/);
    // Ensure wallet lock is still acquired before job row lock
    const walletLockIdx = promote!.body.search(/pg_advisory_xact_lock\s*\(\s*hashtextextended/i);
    const jobLockIdx = promote!.body.search(/from\s+public\.jobs[\s\S]*?for\s+update/i);
    expect(walletLockIdx).toBeGreaterThan(-1);
    expect(jobLockIdx).toBeGreaterThan(walletLockIdx);
  });

  it('keeps public.rpc_get_balance, rpc_charge_application, and rpc_deduct_credits as SECURITY INVOKER with SQL-standard RETURN bodies bound to private_payments', () => {
    const { functions, fullMigrationText } = parseLatestFunctions();
    const wrappers = [
      ['public.rpc_get_balance', 'private_payments.get_balance'],
      ['public.rpc_charge_application', 'private_payments.charge_application'],
      ['public.rpc_deduct_credits', 'private_payments.deduct_credits'],
    ] as const;

    for (const [pubName, privName] of wrappers) {
      const fn = functions.get(pubName);
      expect(fn, pubName).toBeDefined();
      expect(fn!.header, `${pubName} must stay SECURITY INVOKER`).toMatch(/security\s+invoker/i);
      expect(fn!.header, `${pubName} must not be SECURITY DEFINER`).not.toMatch(/security\s+definer/i);
      expect(fn!.header, `${pubName} must pin search_path = ''`).toMatch(/set\s+search_path\s*=\s*''/i);
      expect(fn!.body, `${pubName} must use definition-time RETURN binding`).toMatch(
        new RegExp(`^RETURN\\s+${privName.replace('.', '\\.')}\\s*\\(`, 'i'),
      );
      expect(fullMigrationText, `${privName} must be granted EXECUTE to jobsclick_api`).toMatch(
        new RegExp(`${privName.replace('.', '\\.')}\\s*\\([^)]*\\)[\\s\\S]{0,400}TO\\s+jobsclick_api`, 'i'),
      );
    }
  });

  it('removes the unused legacy flat feature_job cost row', () => {
    const { fullMigrationText } = parseLatestFunctions();
    const deleted = /DELETE\s+FROM\s+public\.credit_action_costs\s+WHERE\s+action\s*=\s*'feature_job'/i.test(
      fullMigrationText,
    );
    expect(deleted, 'Expected a migration deleting legacy feature_job row from credit_action_costs').toBe(true);
  });
});
