import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { readFile } from 'node:fs/promises';

process.env.JWT_SECRET = 'finance-service-test-secret';

const [{ pool }, { generateAuthToken }, finance] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/finance/finance.service.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;
const branchId = '00000000-0000-4000-8000-000000000001';
const token = generateAuthToken({
  id: 'finance-owner',
  username: 'finance-owner',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;
const branchUserToken = generateAuthToken({
  id: 'finance-user',
  username: 'finance-user',
  role: 'USER',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;

function request(pathParams = {}, query = {}, body = {}, authToken = token, selectedBranchId = null) {
  return {
    header: (name) => {
      if (name.toLowerCase() === 'authorization') return `Bearer ${authToken}`;
      if (name.toLowerCase() === 'x-branch-id') return selectedBranchId ?? undefined;
      return undefined;
    },
    params: pathParams,
    query,
    body,
  };
}

afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

function mockPostJournal({ status = 'Draft', periodStatus = 'Open', debit = '10.0000', credit = '10.0000', orgRows = true } = {}) {
  const seen = [];
  const tx = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      seen.push({ text, values });
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT id, branch_id AS "branchId", entry_date, status FROM finance_journals')) {
        return { rows: orgRows ? [{ id: 'journal-a', branchId: null, entry_date: '2026-03-01', status }] : [], rowCount: orgRows ? 1 : 0 };
      }
      if (text.includes('SELECT status FROM finance_periods')) {
        return { rows: periodStatus ? [{ status: periodStatus }] : [], rowCount: periodStatus ? 1 : 0 };
      }
      if (text.includes('SELECT COUNT(*) AS line_count')) {
        return { rows: [{ line_count: 2, debit, credit }], rowCount: 1 };
      }
      if (text.includes('FROM finance_journal_lines line')) return { rows: [], rowCount: 0 };
      if (text.includes("UPDATE finance_journals SET status = 'Posted'")) {
        return { rows: [{ id: 'journal-a', voucherNumber: 'JV-1', status: 'Posted' }], rowCount: 1 };
      }
      throw new Error(`Unexpected finance query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };
  return seen;
}

test('posting a draft journal checks balanced numeric totals and honors open periods', async () => {
  const seen = mockPostJournal();
  const result = await finance.postJournal(request({ id: 'journal-a' }));
  assert.equal(result.status, 'Posted');
  assert.ok(seen.some((entry) => entry.text.includes('finance_periods')));
  assert.ok(seen.some((entry) => entry.text.includes('finance_budget_lines')));
});

test('posting rejects an unbalanced draft journal', async () => {
  const seen = mockPostJournal({ credit: '9.0000' });
  await assert.rejects(
    finance.postJournal(request({ id: 'journal-a' })),
    (error) => error.code === 'JOURNAL_NOT_BALANCED',
  );
  assert.ok(seen.some((entry) => entry.text === 'ROLLBACK'));
  assert.equal(seen.some((entry) => entry.text.includes("UPDATE finance_journals SET status = 'Posted'")), false);
});

test('non-elevated users cannot post journals without a Branch', async () => {
  const seen = mockPostJournal();
  await assert.rejects(
    finance.postJournal(request({ id: 'journal-a' }, {}, {}, branchUserToken)),
    (error) => error.statusCode === 403,
  );
  assert.ok(seen.some((entry) => entry.text === 'ROLLBACK'));
  assert.equal(seen.some((entry) => entry.text.includes("UPDATE finance_journals SET status = 'Posted'")), false);
});

test('posting rejects a locked period', async () => {
  const seen = mockPostJournal({ periodStatus: 'Closed' });
  await assert.rejects(finance.postJournal(request({ id: 'journal-a' })), (error) => error.code === 'FINANCE_PERIOD_CLOSED');
  assert.ok(seen.some((entry) => entry.text === 'ROLLBACK'));
});

test('posting rejects duplicate posting', async () => {
  mockPostJournal({ status: 'Posted' });
  await assert.rejects(finance.postJournal(request({ id: 'journal-a' })), (error) => error.code === 'JOURNAL_ALREADY_POSTED');
});

test('journal operations are tenant-scoped and do not reveal another tenant journal', async () => {
  const seen = mockPostJournal({ orgRows: false });
  await assert.rejects(finance.postJournal(request({ id: 'journal-b' })), (error) => error.statusCode === 404);
  const lookup = seen.find((entry) => entry.text.includes('SELECT id, branch_id AS "branchId", entry_date, status FROM finance_journals'));
  assert.equal(lookup.values[1], 'org-a');
});

test('journal listing is limited to the user assigned Branches when none is selected', async () => {
  let listQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('JOIN user_branches ub')) return { rows: [{ id: branchId }], rowCount: 1 };
    listQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  await finance.listJournals(request({}, {}, {}, branchUserToken));
  assert.match(listQuery.text, /j\.branch_id = ANY\(\$2\)/);
  assert.deepEqual(listQuery.values, ['org-a', [branchId], null]);
});

test('journal listing includes all assigned Branches instead of filtering by the global branch selection', async () => {
  const secondBranchId = '00000000-0000-4000-8000-000000000002';
  const selectedBranchId = '00000000-0000-4000-8000-000000000003';
  let listQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('JOIN user_branches ub')) {
      return { rows: [{ id: branchId }, { id: secondBranchId }], rowCount: 2 };
    }
    listQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  await finance.listJournals(request({}, {}, {}, branchUserToken, selectedBranchId));

  assert.deepEqual(listQuery.values, ['org-a', [branchId, secondBranchId], null]);
  assert.match(listQuery.text, /j\.branch_id = ANY\(\$2\)/);
});

test('elevated journal listing ignores the global branch selection', async () => {
  const selectedBranchId = '00000000-0000-4000-8000-000000000003';
  let listQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    listQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  await finance.listJournals(request({}, {}, {}, token, selectedBranchId));

  assert.deepEqual(listQuery.values, ['org-a', null, null]);
});

test('journal listing does not widen scope when the user has no assigned Branches', async () => {
  let listQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('JOIN user_branches ub')) return { rows: [], rowCount: 0 };
    listQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  await finance.listJournals(request({}, {}, {}, branchUserToken));
  assert.deepEqual(listQuery.values, ['org-a', [], null]);
});

test('journal listing can be restricted to a source type', async () => {
  let listQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    listQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  await finance.listJournals(request({}, { sourceType: 'petty-cash' }));
  assert.match(listQuery.text, /j\.source_type = \$3/);
  assert.match(listQuery.text, /END AS "entryType"/);
  assert.match(listQuery.text, /COALESCE\(SUM\(l\.debit\), 0\)::text AS amount/);
  assert.deepEqual(listQuery.values, ['org-a', null, 'petty-cash']);
});

test('petty cash listing includes legacy PC vouchers without a petty-cash source type', async () => {
  let listQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    listQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  await finance.listJournals(request({}, { sourceType: 'petty-cash' }));
  assert.match(listQuery.text, /j\.voucher_number ILIKE 'PC-%'/);
  assert.deepEqual(listQuery.values, ['org-a', null, 'petty-cash']);
});

test('opening balance listing includes legacy OB vouchers without a source type', async () => {
  let listQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    listQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  await finance.listJournals(request({}, { sourceType: 'opening-balance' }));
  assert.match(listQuery.text, /j\.voucher_number LIKE 'OB-%'/);
  assert.deepEqual(listQuery.values, ['org-a', null, 'opening-balance']);
});

test('journal detail returns only the current organization header and lines', async () => {
  const queries = [];
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    queries.push({ text, values });
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM finance_journals')) {
      return {
        rows: [{
          id: 'journal-a',
          organizationId: 'org-a',
          branchId: null,
          voucherNumber: 'PC-000001',
          date: '2026-03-01',
          status: 'Draft',
          sourceType: 'petty-cash',
        }],
        rowCount: 1,
      };
    }
    if (text.includes('FROM finance_journal_lines line')) {
      return {
        rows: [{ id: 'line-a', accountId: 'account-a', debit: '10.0000', credit: '0.0000' }],
        rowCount: 1,
      };
    }
    throw new Error(`Unexpected journal detail query: ${text}`);
  };

  const result = await finance.getJournal(request({ id: 'journal-a' }));
  assert.equal(result.sourceType, 'petty-cash');
  assert.equal(result.lines[0].accountId, 'account-a');
  assert.equal(queries.find((query) => query.text.includes('FROM finance_journals')).values[1], 'org-a');
  assert.equal(queries.find((query) => query.text.includes('FROM finance_journal_lines line')).values[1], 'org-a');
});

test('journal detail returns the customer or supplier name on its party ledger line', async () => {
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM finance_journals journal')) {
      return {
        rows: [{
          id: 'journal-a',
          organizationId: 'org-a',
          branchId: null,
          sourceType: 'supplier-payment',
          sourceId: 'payment-a',
        }],
        rowCount: 1,
      };
    }
    if (text.includes('FROM supplier_payments payment')) {
      assert.deepEqual(values, ['payment-a', 'org-a']);
      return {
        rows: [{ partyName: 'Konasima Supplier', partyAccountId: 'account-party' }],
        rowCount: 1,
      };
    }
    if (text.includes('FROM finance_journal_lines line')) {
      return {
        rows: [
          { id: 'line-party', accountId: 'account-party', accountName: 'Accounts Payable' },
          { id: 'line-bank', accountId: 'account-bank', accountName: 'ICICI Bank A/c' },
        ],
        rowCount: 2,
      };
    }
    throw new Error(`Unexpected journal detail query: ${text}`);
  };

  const result = await finance.getJournal(request({ id: 'journal-a' }));
  assert.equal(result.lines[0].partyName, 'Konasima Supplier');
  assert.equal(result.lines[1].partyName, null);
});

test('updating a draft journal replaces its lines without changing its source type', async () => {
  const events = [];
  const updatedJournal = {
    id: 'journal-a',
    organizationId: 'org-a',
    branchId: null,
    voucherNumber: 'PC-000001',
    date: '2026-03-02',
    reference: '',
    description: 'Updated petty cash',
    status: 'Draft',
    sourceType: 'petty-cash',
  };
  const tx = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      events.push({ text, values });
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('FOR UPDATE')) {
        return { rows: [{ id: 'journal-a', branchId: null, status: 'Draft', sourceType: 'petty-cash' }], rowCount: 1 };
      }
      if (text.includes('SELECT status FROM finance_periods')) return { rows: [], rowCount: 0 };
      if (text.includes('UPDATE finance_journals')) return { rows: [updatedJournal], rowCount: 1 };
      if (text.startsWith('DELETE FROM finance_journal_lines')) return { rows: [], rowCount: 2 };
      if (text.includes('INSERT INTO finance_journal_lines')) return { rows: [], rowCount: 1 };
      throw new Error(`Unexpected update journal query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected update journal scope query: ${text}`);
  };

  const result = await finance.updateJournal(request({ id: 'journal-a' }, {}, {
    organizationId: 'org-a',
    journalType: 'petty-cash',
    date: '2026-03-02',
    description: 'Updated petty cash',
    lines: [
      { accountId: 'cash', debit: '10', credit: '0' },
      { accountId: 'expense', debit: '0', credit: '9' },
    ],
  }));
  assert.equal(result.sourceType, 'petty-cash');
  assert.equal(result.lines.length, 2);
  assert.equal(result.lines.reduce((sum, line) => sum + Number(line.debit), 0), 10);
  assert.equal(result.lines.reduce((sum, line) => sum + Number(line.credit), 0), 9);
  assert.ok(events.some((event) => event.text.startsWith('DELETE FROM finance_journal_lines')));
  assert.ok(events.some((event) => event.text === 'COMMIT'));
});

test('a failed line insert rolls back draft creation', async () => {
  const events = [];
  const tx = {
    async query(sql) {
      const text = typeof sql === 'string' ? sql : sql.text;
      events.push(text);
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT status FROM finance_periods')) return { rows: [], rowCount: 0 };
      if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 0 };
      if (text.includes('SELECT voucher_prefix')) return { rows: [], rowCount: 0 };
      if (text.includes('SELECT COALESCE(MAX')) return { rows: [{ next: 1 }], rowCount: 1 };
      if (text.includes('INSERT INTO finance_journals')) return { rows: [{ id: 'created' }], rowCount: 1 };
      if (text.includes('INSERT INTO finance_journal_lines')) throw new Error('forced line failure');
      throw new Error(`Unexpected transaction query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };
  await assert.rejects(finance.createJournal(request({}, {}, {
    date: '2026-03-01',
    lines: [
      { accountId: 'a', debit: '10', credit: '0' },
      { accountId: 'b', debit: '0', credit: '10' },
    ],
  })), /forced line failure/);
  assert.ok(events.includes('ROLLBACK'));
  assert.equal(events.at(-1), 'ROLLBACK');
});

test('opening balance journals are tagged and receive their own voucher sequence', async () => {
  let insertedJournalValues;
  const tx = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT status FROM finance_periods')) return { rows: [], rowCount: 0 };
      if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 0 };
      if (text.includes('SELECT COALESCE(MAX')) return { rows: [{ next: 3 }], rowCount: 1 };
      if (text.includes('INSERT INTO finance_journals')) {
        insertedJournalValues = values;
        return { rows: [{ id: values[0], voucherNumber: values[3], status: 'Draft' }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO finance_journal_lines')) return { rows: [], rowCount: 1 };
      throw new Error(`Unexpected opening balance query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected opening balance scope query: ${text}`);
  };

  const journal = await finance.createJournal(request({}, {}, {
    journalType: 'opening-balance',
    date: '2026-01-01',
    description: 'Opening balances',
    lines: [
      { accountId: 'cash', debit: '100', credit: '0' },
      { accountId: 'equity', debit: '0', credit: '90' },
    ],
  }));
  assert.equal(journal.voucherNumber, 'OB-000003');
  assert.equal(insertedJournalValues[7], 'opening-balance');
  assert.equal(journal.lines.reduce((sum, line) => sum + Number(line.debit), 0), 100);
  assert.equal(journal.lines.reduce((sum, line) => sum + Number(line.credit), 0), 90);
});

test('aging and financial report queries are tenant-scoped and return database totals unchanged', async () => {
  const calls = [];
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    calls.push({ text, values });
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM invoices WHERE balance > 0')) {
      return { rows: [{ partyId: 'supplier-a', current: '5.0000', days1To30: '10.0000', total: '15.0000' }], rowCount: 1 };
    }
    if (text.includes('FROM finance_accounts a CROSS JOIN bounds')) {
      return { rows: [{ accountCode: '4000', currentPeriod: '100.0000', previousPeriod: '80.0000', variance: '20.0000' }], rowCount: 1 };
    }
    if (text.includes('FROM direct_sales sale CROSS JOIN bounds')) {
      return { rows: [{ sales: 2, purchases: 3 }], rowCount: 1 };
    }
    throw new Error(`Unexpected report query: ${text}`);
  };
  const aging = await finance.getAgingReport(request({ type: 'ap' }, { asOf: '2026-03-31' }));
  const report = await finance.getFinanceReport(request({ report: 'profit-loss' }, { from: '2026-03-01', to: '2026-03-31' }));
  assert.equal(aging[0].total, '15.0000');
  assert.equal(report.rows[0].variance, '20.0000');
  assert.deepEqual(report.unpostedTransactions, { sales: 2, purchases: 3 });
  const profitLossQuery = calls.find((call) => call.text.includes('FROM finance_accounts a CROSS JOIN bounds'));
  assert.match(profitLossQuery.text, /AND a\.sub_type = 'Account'/);
  const agingQuery = calls.find((call) => call.text.includes('FROM invoices WHERE balance > 0'));
  assert.match(agingQuery.text, /'APPROVED', 'POSTED'/);
  assert.match(agingQuery.text, /'dueDate'/);
  assert.match(agingQuery.text, /'balance'/);
  assert.ok(calls.filter((call) => call.values?.[0] === 'org-a').length >= 2);
  assert.ok(calls.filter((call) => !call.text.includes('FROM auth_sessions')).every((call) => call.text.includes('organization_id')));
  const unpostedQuery = calls.find((call) => call.text.includes('FROM direct_sales sale CROSS JOIN bounds'));
  assert.match(unpostedQuery.text, /sale\.approved = TRUE/);
  assert.match(unpostedQuery.text, /invoice\.status = 'Approved'/);
  assert.match(unpostedQuery.text, /journal\.status IN \('Posted', 'Reversed'\)/);
  assert.match(unpostedQuery.text, /sale\.branch_id = ANY\(\$4\)/);
  assert.match(unpostedQuery.text, /invoice\.branch_id = ANY\(\$4::text\[\]\)/);
});

test('AR aging uses posted sales and receipts with invoice allocations as of the report date', async () => {
  let agingQuery;
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    agingQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  const rows = await finance.getAgingReport(request({ type: 'ar' }, { asOf: '2026-03-31' }));

  assert.deepEqual(rows, []);
  assert.match(agingQuery.text, /sales_journal\.status = 'Posted'/);
  assert.match(agingQuery.text, /receipt_journal\.status = 'Posted'/);
  assert.match(agingQuery.text, /sales_journal\.entry_date <= \$2::date/);
  assert.match(agingQuery.text, /receipt_journal\.entry_date <= \$2::date/);
  assert.match(agingQuery.text, /finance_invoice_allocations allocation/);
  assert.match(agingQuery.text, /allocation\.account_type = 'AR'/);
  assert.match(agingQuery.text, /invoice_mode = 'Cumulative'/);
  assert.doesNotMatch(agingQuery.text, /ds\.outstanding_amount/);
  assert.deepEqual(agingQuery.values, ['org-a', '2026-03-31', null]);
});

test('trial balance groups by the lateral opening balance value', async () => {
  let reportQuery;
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    reportQuery = { text, values };
    return {
      rows: [{
        accountId: 'account-a',
        accountCode: '1000',
        accountName: 'Cash',
        accountType: 'Assets',
        openingBalance: '100.0000',
        debit: '25.0000',
        credit: '0.0000',
        balance: '25.0000',
      }],
      rowCount: 1,
    };
  };

  const rows = await finance.getFinanceReport(request({ report: 'trial-balance' }, {
    from: '2026-03-01',
    to: '2026-03-31',
  }));
  assert.equal(rows[0].openingBalance, '100.0000');
  assert.match(reportQuery.text, /GROUP BY a\.id,\s*opening\.balance/);
  assert.deepEqual(reportQuery.values, ['org-a', '2026-03-01', '2026-03-31', null, null, null]);
});

test('general ledger filters rows by date while retaining prior activity in running balances', async () => {
  let reportQuery;
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM branches b')) return { rows: [{ id: branchId }], rowCount: 1 };
    reportQuery = { text, values };
    return {
      rows: [{
        accountId: 'account-a',
        balance: '125.0000',
        reference: 'FPI-01',
        totalCount: 1,
        periodTotalDebit: '75.0000',
        periodTotalCredit: '50.0000',
        periodNetChange: '25.0000',
      }],
      rowCount: 1,
    };
  };

  const report = await finance.getFinanceReport(request({ report: 'general-ledger' }, {
    from: '2026-03-01',
    to: '2026-03-31',
    branchId,
    accountId: 'account-a',
    costCenter: 'Retail',
  }));
  assert.equal(report.data[0].balance, '125.0000');
  assert.equal(report.data[0].reference, 'FPI-01');
  assert.equal(report.total, 1);
  assert.equal(report.period_total_debit, '75.0000');
  assert.equal(report.period_total_credit, '50.0000');
  assert.equal(report.period_net_change, '25.0000');
  assert.match(reportQuery.text, /WITH ledger AS/);
  assert.match(reportQuery.text, /SUM\(l\.debit \+ \(-l\.credit\)\) OVER/);
  assert.match(reportQuery.text, /PARTITION BY l\.account_id/);
  assert.match(reportQuery.text, /ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING/);
  assert.match(reportQuery.text, /\), 0\) \+ l\.debit \+ \(-l\.credit\)\)::text AS balance/);
  assert.match(reportQuery.text, /ORDER BY j\.entry_date, j\.voucher_number, a\.code, l\.line_number, j\.id, l\.id/);
  assert.match(reportQuery.text, /"journalId", "lineId"/);
  assert.match(reportQuery.text, /j\.status = 'Posted'/);
  assert.match(reportQuery.text, /j\.reference AS reference/);
  assert.match(reportQuery.text, /SELECT \* FROM ledger\s+WHERE \(\$2::date IS NULL OR date >= \$2\)/);
  assert.match(reportQuery.text, /SUM\(debit::numeric\)/);
  assert.match(reportQuery.text, /SUM\(credit::numeric\)/);
  assert.match(reportQuery.text, /LIMIT \$7 OFFSET \$8/);
  assert.deepEqual(reportQuery.values, [
    'org-a',
    '2026-03-01',
    '2026-03-31',
    [branchId],
    'account-a',
    'Retail',
    100,
    0,
    null,
  ]);
});

test('general ledger ignores the global branch header unless a report branch is selected', async () => {
  let reportQuery;
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    reportQuery = { text, values };
    return {
      rows: [{
        accountId: null,
        totalCount: 0,
        periodTotalDebit: '0',
        periodTotalCredit: '0',
        periodNetChange: '0',
      }],
      rowCount: 1,
    };
  };

  const report = await finance.getFinanceReport(
    request({ report: 'general-ledger' }, {}, {}, token, branchId),
  );
  assert.deepEqual(report, {
    data: [],
    total: 0,
    period_total_debit: '0',
    period_total_credit: '0',
    period_net_change: '0',
  });
  assert.deepEqual(reportQuery.values, ['org-a', null, null, null, null, null, 100, 0, null]);
});

test('general ledger rejects invalid pagination parameters', async () => {
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected report query: ${text}`);
  };

  await assert.rejects(
    finance.getFinanceReport(request({ report: 'general-ledger' }, { limit: '0' })),
    /Limit must be between 1 and 500/,
  );
});

test('general ledger filters rows by posting status', async () => {
  let reportQuery;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    reportQuery = { text };
    return {
      rows: [{
        accountId: null,
        totalCount: 0,
        periodTotalDebit: '0',
        periodTotalCredit: '0',
        periodNetChange: '0',
      }],
      rowCount: 1,
    };
  };

  for (const [postingStatus, expectedClause] of [
    ['posted', /j\.status = 'Posted'/],
    ['not-posted', /j\.status <> 'Posted'/],
    ['all', null],
  ]) {
    await finance.getFinanceReport(request(
      { report: 'general-ledger' },
      { postingStatus },
    ));
    if (expectedClause) {
      assert.match(reportQuery.text, expectedClause);
    } else {
      assert.doesNotMatch(reportQuery.text, /j\.status\s*(?:<>|=)\s*'Posted'/);
    }
  }
});

test('general ledger rejects unsupported posting status filters', async () => {
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected report query: ${text}`);
  };

  await assert.rejects(
    finance.getFinanceReport(request({ report: 'general-ledger' }, { postingStatus: 'pending' })),
    /Posting status must be Posted, Not Posted, or All/,
  );
});

test('finance report cost-center filter rejects oversized input', async () => {
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected report query: ${text}`);
  };
  await assert.rejects(
    finance.getFinanceReport(request({ report: 'general-ledger' }, { costCenter: 'x'.repeat(121) })),
    /Cost center must be at most 120 characters/,
  );
});

test('balance sheet reports liabilities and equity as credit-normal balances', async () => {
  let reportQuery;
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM branches b')) return { rows: [{ id: branchId }], rowCount: 1 };
    reportQuery = { text, values };
    return { rows: [], rowCount: 0 };
  };

  await finance.getFinanceReport(request({ report: 'balance-sheet' }, {
    to: '2026-03-31',
    branchId,
  }));
  assert.equal((reportQuery.text.match(/CASE WHEN a\.account_type = 'Assets' THEN l\.debit - l\.credit ELSE l\.credit - l\.debit END/g) ?? []).length, 2);
  assert.deepEqual(reportQuery.values, ['org-a', '2026-03-31', [branchId], null, null]);
});

test('budget actuals use income credit-normal balances for actual, variance, and percentage', async () => {
  let reportQuery;
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    reportQuery = { text, values };
    return { rows: [{ actual: '40.0000', variance: '60.0000' }], rowCount: 1 };
  };

  const rows = await finance.getBudgetVsActual(request({}, { budgetId: 'budget-a' }));
  assert.equal(rows[0].actual, '40.0000');
  assert.equal((reportQuery.text.match(/CASE WHEN a\.account_type = 'Income' THEN jl\.credit - jl\.debit/g) ?? []).length, 3);
  assert.deepEqual(reportQuery.values, ['org-a', 'budget-a', null]);
});

test('tax summary returns rates, applies date filters, and nets reversal entries', async () => {
  let reportQuery;
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    reportQuery = { text, values };
    return {
      rows: [{ taxCode: 'GST-5', taxName: 'GST 5%', taxRate: '5.000000', taxableAmount: '0.0000', taxAmount: '0.0000' }],
      rowCount: 1,
    };
  };

  const rows = await finance.getFinanceReport(request({ report: 'tax-summary' }, {
    from: '2026-04-01',
    to: '2026-04-30',
  }));
  assert.equal(rows[0].taxRate, '5.000000');
  assert.equal(rows[0].taxableAmount, '0.0000');
  assert.match(reportQuery.text, /tc\.rate::text AS "taxRate"/);
  assert.equal((reportQuery.text.match(/CASE WHEN j\.reversal_of IS NOT NULL THEN -l\.taxable_amount/g) ?? []).length, 1);
  assert.equal((reportQuery.text.match(/CASE WHEN j\.reversal_of IS NOT NULL THEN -l\.tax_amount/g) ?? []).length, 1);
  assert.deepEqual(reportQuery.values, ['org-a', '2026-04-01', '2026-04-30', null, null]);
});

test('creating a financial year inserts contiguous monthly periods in one transaction', async () => {
  const inserted = [];
  const events = [];
  const tx = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      events.push(text);
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT 1 FROM finance_periods')) return { rows: [], rowCount: 0 };
      if (text.includes('INSERT INTO finance_periods')) {
        inserted.push(values);
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected fiscal year query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };

  const result = await finance.createFiscalYear(request({}, {}, {
    fiscalYear: 'FY2026',
    startDate: '2026-01-15',
    endDate: '2026-12-31',
  }));
  assert.equal(result.periodCount, 12);
  assert.equal(inserted.length, 12);
  assert.deepEqual(inserted[0].slice(2, 6), [1, 'Jan 2026', '2026-01-15', '2026-01-31']);
  assert.deepEqual(inserted.at(-1).slice(2, 6), [12, 'Dec 2026', '2026-12-01', '2026-12-31']);
  assert.equal(events.at(-1), 'COMMIT');
});

test('listing financial years returns date-only values without timezone conversion', async () => {
  let fiscalYearQuery = '';
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM finance_periods')) {
      fiscalYearQuery = text;
      return {
        rows: [{
          fiscalYear: 'FY2026-27',
          startDate: '2026-11-01',
          endDate: '2027-10-31',
          periodCount: 12,
          status: 'Open',
          periods: [],
        }],
        rowCount: 1,
      };
    }
    throw new Error(`Unexpected fiscal year query: ${text}`);
  };

  const years = await finance.listFiscalYears(request());

  assert.match(fiscalYearQuery, /MIN\(start_date\)::text AS "startDate"/);
  assert.match(fiscalYearQuery, /MAX\(end_date\)::text AS "endDate"/);
  assert.equal(years[0].startDate, '2026-11-01');
  assert.equal(years[0].endDate, '2027-10-31');
});

test('financial year creation rejects duplicates and rolls back without inserting periods', async () => {
  const events = [];
  const tx = {
    async query(sql) {
      const text = typeof sql === 'string' ? sql : sql.text;
      events.push(text);
      if (text === 'BEGIN' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT 1 FROM finance_periods')) return { rows: [{ '?column?': 1 }], rowCount: 1 };
      throw new Error(`Unexpected fiscal year query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };

  await assert.rejects(finance.createFiscalYear(request({}, {}, {
    fiscalYear: 'FY2026',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
  })), (error) => error.statusCode === 409);
  assert.ok(events.includes('ROLLBACK'));
  assert.equal(events.some((text) => text.includes('INSERT INTO finance_periods')), false);
});

test('updating an open financial year renames its period rows within the organization', async () => {
  const updates = [];
  const tx = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT id, period_number AS "periodNumber"')) {
        return { rows: [{ id: 'period-a', periodNumber: 1, startDate: '2026-01-01', endDate: '2026-01-31', status: 'Open' }], rowCount: 1 };
      }
      if (text.includes('SELECT 1 FROM finance_periods') && text.includes('fiscal_year = $2')) return { rows: [], rowCount: 0 };
      if (text.includes('SELECT 1 FROM finance_periods') && text.includes('start_date <= $4::date')) return { rows: [], rowCount: 0 };
      if (text.includes('SELECT 1 FROM finance_journals')) return { rows: [], rowCount: 0 };
      if (text.includes('UPDATE finance_periods')) {
        updates.push(values);
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected fiscal year query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };

  const result = await finance.updateFiscalYear({
    ...request({ fiscalYear: 'FY2026' }, {}, {
      fiscalYear: 'FY26',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }),
  });
  assert.equal(result.fiscalYear, 'FY26');
  assert.deepEqual(updates[0].slice(0, 5), ['FY26', 'Jan 2026', '2026-01-01', '2026-01-31', 'period-a']);
});

test('saving account mappings replaces organization mappings and permits clearing both accounts', async () => {
  const statements = [];
  const tx = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push({ text, values });
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('FROM finance_accounts') && text.includes("code ILIKE 'SYS-%'")) return { rows: [], rowCount: 0 };
      if (text.includes('INSERT INTO finance_account_mappings')) return { rows: [], rowCount: 1 };
      if (text.includes('SELECT transaction_type AS')) {
        return { rows: [{ transactionType: 'Sales', debitAccountId: 'cash-a', creditAccountId: 'sales-a' }], rowCount: 1 };
      }
      if (text.includes('DELETE FROM finance_account_mappings')) return { rows: [], rowCount: 2 };
      throw new Error(`Unexpected account mapping query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };

  const mappings = await finance.saveAccountMappings(request({}, {}, {
    mappings: [
      { transactionType: 'Sales', debitAccountId: 'cash-a', creditAccountId: 'sales-a' },
      { transactionType: 'Purchase', debitAccountId: '', creditAccountId: '' },
    ],
  }));
  assert.equal(statements.filter(({ text }) => text.includes('INSERT INTO finance_account_mappings')).length, 1);
  const deletion = statements.find(({ text }) => text.includes('DELETE FROM finance_account_mappings'));
  assert.equal(deletion.values[0], 'org-a');
  assert.deepEqual(deletion.values[1], ['Sales', 'Purchase']);
  assert.equal(mappings.length, 1);
  assert.equal(statements.at(-1).text, 'COMMIT');
});

test('saving account mappings rejects system-generated accounts', async () => {
  const events = [];
  const tx = {
    async query(sql) {
      const text = typeof sql === 'string' ? sql : sql.text;
      events.push(text);
      if (text === 'BEGIN' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes("code ILIKE 'SYS-%'")) return { rows: [{ code: 'SYS-CASH' }], rowCount: 1 };
      throw new Error(`Unexpected account mapping query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };

  await assert.rejects(finance.saveAccountMappings(request({}, {}, {
    mappings: [{ transactionType: 'Sales', debitAccountId: 'system-cash', creditAccountId: 'sales-a' }],
  })), /System-generated accounts cannot be mapped/);
  assert.ok(events.includes('ROLLBACK'));
  assert.equal(events.some((text) => text.includes('DELETE FROM finance_account_mappings')), false);
});

test('saving account mappings rejects incomplete pairs and rolls back', async () => {
  const events = [];
  const tx = {
    async query(sql) {
      const text = typeof sql === 'string' ? sql : sql.text;
      events.push(text);
      if (text === 'BEGIN' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      throw new Error(`Unexpected account mapping query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };

  await assert.rejects(finance.saveAccountMappings(request({}, {}, {
    mappings: [{ transactionType: 'Sales', debitAccountId: 'cash-a', creditAccountId: '' }],
  })), /Select both debit and credit accounts/);
  assert.ok(events.includes('ROLLBACK'));
  assert.equal(events.some((text) => text.includes('DELETE FROM finance_account_mappings')), false);
});

test('bank account and currency lists expose INR only within the current organization', async () => {
  const calls = [];
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    calls.push({ text, values });
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM finance_bank_accounts ba')) {
      return { rows: [{ id: 'bank-a', currencyCode: 'INR', openingBalance: '100.0000' }], rowCount: 1 };
    }
    if (text.includes('FROM finance_currencies')) {
      return { rows: [{ id: 'currency-a', code: 'INR' }], rowCount: 1 };
    }
    throw new Error(`Unexpected finance query: ${text}`);
  };

  const bankAccounts = await finance.listBankAccounts(request());
  const currencies = await finance.listFinanceCurrencies(request());
  assert.equal(bankAccounts[0].currencyCode, 'INR');
  assert.equal(currencies[0].code, 'INR');
  assert.match(calls.find(({ text }) => text.includes('FROM finance_currencies')).text, /code = 'INR'/);
  assert.ok(calls.filter(({ text }) => !text.includes('FROM auth_sessions')).every(({ text, values }) =>
    text.includes('organization_id = $1') && values[0] === 'org-a'));
});

test('currency catalog seeds existing and newly created organizations', async () => {
  const [migration, inrMigration, freshDeploy] = await Promise.all([
    readFile(new URL('../../db/migrate/50_currency_catalog.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/migrate/51_finance_inr_only.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/deploy_fresh.sql', import.meta.url), 'utf8'),
  ]);
  const seededCodes = [...migration.matchAll(/^\('([A-Z]{3})',/gm)].map((match) => match[1]);

  assert.equal(seededCodes.length, 154);
  assert.equal(new Set(seededCodes).size, seededCodes.length);
  assert.ok(['AED', 'INR', 'SAR', 'USD'].every((code) => seededCodes.includes(code)));
  assert.match(migration, /CROSS JOIN public\.currency_catalog/);
  assert.match(migration, /CREATE TRIGGER finance_seed_organization_currencies_trigger/);
  assert.match(freshDeploy, /\\ir migrate\/50_currency_catalog\.sql/);
  assert.match(inrMigration, /SET is_active = FALSE\s+WHERE code <> 'INR'/);
  assert.match(inrMigration, /base_currency_id/);
  assert.match(inrMigration, /finance_bank_accounts ba/);
  assert.doesNotMatch(inrMigration, /UPDATE public\.currency_catalog/);
  assert.match(freshDeploy, /\\ir migrate\/51_finance_inr_only\.sql/);
});

test('Finance currency creation rejects non-INR currencies', async () => {
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected finance query: ${text}`);
  };
  await assert.rejects(
    finance.saveCurrency(request({}, {}, { code: 'USD', name: 'US Dollar', symbol: '$' })),
    /Finance supports INR only/,
  );
});

test('updating a bank account is organization-scoped and persists ledger, currency, and status', async () => {
  let update;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM finance_currencies')) return { rows: [{ id: 'currency-a' }], rowCount: 1 };
    if (text.includes('UPDATE finance_bank_accounts')) {
      update = { text, values };
      return { rows: [{ id: 'bank-a', isActive: false }], rowCount: 1 };
    }
    throw new Error(`Unexpected bank account query: ${text}`);
  };

  const result = await finance.updateBankAccount(request({ id: 'bank-a' }, {}, {
    name: 'Cash Drawer',
    type: 'Cash',
    bankName: 'Cash on hand',
    accountNumber: 'DRAWER-1',
    currencyId: 'currency-a',
    ledgerAccountId: 'ledger-a',
    openingBalance: '12.50',
    isActive: false,
  }));
  assert.equal(result.isActive, false);
  assert.match(update.text, /WHERE id = \$1 AND organization_id = \$2/);
  assert.deepEqual(update.values, [
    'bank-a', 'org-a', 'Cash Drawer', 'Cash', 'Cash on hand',
    'DRAWER-1', 'currency-a', 'ledger-a', '12.50', false,
  ]);
});

test('deleting a bank account is organization-scoped and reports in-use accounts as conflicts', async () => {
  let deleteQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('DELETE FROM finance_bank_accounts')) {
      deleteQuery = { text, values };
      return { rows: [{ id: 'bank-a' }], rowCount: 1 };
    }
    throw new Error(`Unexpected bank account query: ${text}`);
  };

  assert.deepEqual(await finance.deleteBankAccount(request({ id: 'bank-a' })), { id: 'bank-a' });
  assert.match(deleteQuery.text, /WHERE id = \$1 AND organization_id = \$2/);
  assert.deepEqual(deleteQuery.values, ['bank-a', 'org-a']);

  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('DELETE FROM finance_bank_accounts')) {
      throw Object.assign(new Error('foreign key violation'), { code: '23503' });
    }
    throw new Error(`Unexpected bank account query: ${text}`);
  };
  await assert.rejects(finance.deleteBankAccount(request({ id: 'bank-a' })), (error) => error.statusCode === 409);
});

test('VAT categories list includes effective dates and ledger accounts within the organization', async () => {
  const calls = [];
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    calls.push({ text, values });
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM finance_tax_categories')) {
      return { rows: [{ id: 'vat-a', name: 'Standard', startDate: '2026-01-01', isActive: true }], rowCount: 1 };
    }
    throw new Error(`Unexpected VAT query: ${text}`);
  };

  const categories = await finance.listTaxCategories(request());
  const query = calls.find(({ text }) => text.includes('FROM finance_tax_categories'));
  assert.equal(categories[0].startDate, '2026-01-01');
  assert.match(query.text, /account_receivable_id/);
  assert.match(query.text, /account_payable_id/);
  assert.match(query.text, /organization_id = \$1/);
  assert.equal(query.values[0], 'org-a');
});

test('saving VAT category persists effective dates, account links, active state, and tenant scope', async () => {
  const calls = [];
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    calls.push({ text, values });
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('INSERT INTO finance_tax_categories')) {
      return { rows: [{ id: 'vat-a', code: 'STANDARD', isActive: false }], rowCount: 1 };
    }
    throw new Error(`Unexpected VAT query: ${text}`);
  };

  const category = await finance.saveTaxCategory(request({}, {}, {
    name: 'Standard',
    rate: '5.000000',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    accountReceivableId: 'ar-a',
    accountPayableId: 'ap-a',
    description: 'Standard rate',
    isActive: false,
  }));
  const query = calls.find(({ text }) => text.includes('INSERT INTO finance_tax_categories'));
  assert.equal(category.code, 'STANDARD');
  assert.equal(category.isActive, false);
  assert.equal('arabicName' in category, false);
  assert.equal(query.values[0], 'org-a');
  assert.match(query.text, /VALUES \(\$1, \$2, \$3, NULL,/);
  assert.doesNotMatch(query.text, /arabic_name\s*=\s*EXCLUDED\.arabic_name/);
  assert.deepEqual(query.values.slice(1, 9), [
    'STANDARD', 'Standard', '5.000000', '2026-01-01',
    '2026-12-31', 'ar-a', 'ap-a', 'Standard rate',
  ]);
  assert.equal(query.values[9], false);
});

test('saving VAT category rejects an end date before its start date', async () => {
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected VAT query: ${text}`);
  };
  await assert.rejects(finance.saveTaxCategory(request({}, {}, {
    name: 'Standard',
    rate: '5',
    startDate: '2026-02-01',
    endDate: '2026-01-31',
    accountReceivableId: 'ar-a',
    accountPayableId: 'ap-a',
  })), /End date must not be before start date/);
});
