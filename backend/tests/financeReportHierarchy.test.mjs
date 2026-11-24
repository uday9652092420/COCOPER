import assert from "node:assert/strict";
import test from "node:test";
import { buildReportAccountHierarchy } from "../../src/finance-migration/src/utils/reportAccountHierarchy.ts";

test("finance report hierarchy keeps group rows separate and aggregates posting accounts", () => {
  const rows = buildReportAccountHierarchy(
    [
      { accountId: "account-1", accountCode: "1010", accountName: "Cash", subType: "Account", parentId: "subgroup-1" },
      { accountId: "group-1", accountCode: "1000", accountName: "Assets", subType: "Group", parentId: null },
      { accountId: "subgroup-1", accountCode: "1010-1", accountName: "Current Assets", subType: "Sub Group", parentId: "group-1" },
      { accountId: "account-2", accountCode: "1020", accountName: "Bank", subType: "Account", parentId: "subgroup-1" },
    ],
    (account) => account.accountId === "account-1" ? 125 : account.accountId === "account-2" ? 75 : 0,
    0,
    (left, right) => left + right,
  );

  assert.deepEqual(rows.map(({ account, kind, depth, value }) => ({
    id: account.accountId,
    kind,
    depth,
    value,
  })), [
    { id: "group-1", kind: "group", depth: 0, value: 200 },
    { id: "subgroup-1", kind: "subgroup", depth: 1, value: 200 },
    { id: "account-1", kind: "account", depth: 2, value: 125 },
    { id: "account-2", kind: "account", depth: 2, value: 75 },
  ]);
});
