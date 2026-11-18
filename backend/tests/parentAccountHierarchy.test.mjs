import assert from 'node:assert/strict';
import test from 'node:test';

const {
  buildParentAccountOptionsQuery,
  validateParentAccountSelection,
} = await import('../finance-migration/backend/src/finance/parent-account-rules.ts');

const scope = {
  org_id: 'org-1',
  business_unit_id: 'bu-1',
  account_type: 'Assets',
};

const group = {
  id: 'group-1',
  ...scope,
  name_en: 'Assets',
  parent_id: null,
  is_group: true,
  is_active: true,
};

const subGroup = {
  id: 'sub-group-1',
  ...scope,
  name_en: 'Current Assets',
  parent_id: group.id,
  is_group: true,
  is_active: true,
};

test('parent option queries enforce the hierarchy and exact business-unit scope', () => {
  assert.equal(buildParentAccountOptionsQuery('Group'), null);

  const subGroupQuery = buildParentAccountOptionsQuery('Sub Group');
  assert.match(subGroupQuery, /candidate\.org_id = \$1/);
  assert.match(subGroupQuery, /candidate\.business_unit_id = \$2/);
  assert.match(subGroupQuery, /candidate\.account_type = \$3/);
  assert.match(subGroupQuery, /candidate\.is_active = true/);
  assert.match(subGroupQuery, /candidate\.is_group = true/);
  assert.match(subGroupQuery, /candidate\.parent_id IS NULL/);
  assert.doesNotMatch(subGroupQuery, /business_unit_id IS NULL/);

  const accountQuery = buildParentAccountOptionsQuery('Account');
  assert.match(accountQuery, /candidate\.parent_id IS NOT NULL/);
  assert.match(accountQuery, /group_parent\.is_group = true/);
  assert.match(accountQuery, /group_parent\.parent_id IS NULL/);
  assert.match(accountQuery, /group_parent\.is_active = true/);
});

test('Sub Groups require a matching active top-level Group parent', () => {
  assert.equal(validateParentAccountSelection('Sub Group', group, scope), null);
  assert.equal(
    validateParentAccountSelection('Sub Group', subGroup, scope),
    'Parent account must be a Group account',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', null, scope),
    'Sub Group account must have a parent Group account',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', null, scope, null, 'stale-id'),
    'Selected parent account does not exist or is no longer available',
  );
});

test('Accounts require a matching active Sub Group under a valid Group', () => {
  assert.equal(validateParentAccountSelection('Account', subGroup, scope, group), null);
  assert.equal(
    validateParentAccountSelection('Account', group, scope, null),
    'Parent account must be a Sub Group account',
  );
  assert.equal(
    validateParentAccountSelection('Account', subGroup, scope, {
      ...group,
      is_active: false,
    }),
    'Parent account is inactive',
  );
});

test('parent validation rejects stale, inactive, or out-of-scope records', () => {
  assert.equal(validateParentAccountSelection('Group', null, scope), null);
  assert.equal(
    validateParentAccountSelection('Group', null, scope, null, 'stale-id'),
    'Group accounts cannot have a parent account',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', null, scope),
    'Sub Group account must have a parent Group account',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', { ...group, is_active: false }, scope),
    'Parent account is inactive',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', { ...group, business_unit_id: 'bu-2' }, scope),
    'Parent account must belong to the same business unit',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', { ...group, org_id: 'org-2' }, scope),
    'Parent account must belong to the same organization',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', { ...group, account_type: 'Liabilities' }, scope),
    'Parent account type (Liabilities) does not match selected type (Assets)',
  );
});
