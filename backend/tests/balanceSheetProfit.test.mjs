import assert from "node:assert/strict";
import test from "node:test";
import {
  getBalanceSheetAccountAmount,
  isRetainedEarningsAccount,
} from "../../src/finance-migration/src/utils/balanceSheetRetainedEarnings.ts";
import { BalanceSheetService } from "../finance-migration/backend/src/finance/balance-sheet.service.ts";

test("Balance Sheet uses net profit only for Retained Earnings posting accounts", () => {
  assert.equal(isRetainedEarningsAccount("Retained Earning", "Account"), true);
  assert.equal(isRetainedEarningsAccount("Retained Earnings", "Account"), true);
  assert.equal(isRetainedEarningsAccount("Retained Earnings", "Sub Group"), false);
  assert.equal(
    getBalanceSheetAccountAmount("Retained Earning", "Account", "0", 7572677.67),
    7572677.67,
  );
  assert.equal(
    getBalanceSheetAccountAmount("Retained Earnings", "Sub Group", "25", 7572677.67),
    25,
  );
  assert.equal(
    getBalanceSheetAccountAmount("Owner Capital", "Account", "100", 7572677.67),
    100,
  );
});

test("Araiqa Balance Sheet service uses P&L net profit for Retained Earnings", async () => {
  let queryCount = 0;
  const dbService = {
    async query(sql) {
      queryCount += 1;
      const query = String(sql);
      if (query.includes("AND LOWER(coa.account_type) = 'income'")) {
        return { rows: [{ amount: "-1000" }] };
      }
      if (query.includes("AND LOWER(coa.account_type) = 'expenses'")) {
        return { rows: [{ amount: "200" }] };
      }
      return {
        rows: [
          {
            account_type: "Equity",
            code: "3300",
            name: "Retained Earning",
            balance: "0",
          },
        ],
      };
    },
  };
  const service = new BalanceSheetService(dbService);

  const result = await service.getBalanceSheet("org-1", {});

  assert.equal(queryCount, 3);
  assert.deepEqual(result.data.equity[0].items, [
    { name: "Retained Earnings", amount: -800 },
  ]);
  assert.equal(result.totals.totalEquity, -800);
});
