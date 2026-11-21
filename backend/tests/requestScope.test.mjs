import assert from 'node:assert/strict';
import test from 'node:test';

process.env.JWT_SECRET = 'request-scope-test-secret';

const [{ pool }, { generateAuthToken }, { requireOrganizationScope, resolveRequestOrganizationScope }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/utils/requestScope.ts'),
]);

const originalQuery = pool.query;
const organizationToken = generateAuthToken({
  id: 'user-a',
  username: 'user-a',
  role: 'Manager',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;

test.afterEach(() => {
  pool.query = originalQuery;
});

test('requires authentication before resolving an organization scope', async () => {
  await assert.rejects(
    resolveRequestOrganizationScope({
      header: () => undefined,
      query: {},
      body: {},
    }),
    (error) => error.statusCode === 401,
  );
});

test('rejects organization selectors that differ from the authenticated organization', async () => {
  pool.query = async () => ({ rowCount: 1, rows: [{}] });
  const mismatches = [
    { header: { 'x-organization-id': 'org-b' }, query: {}, body: {} },
    { header: {}, query: { organizationId: 'org-b' }, body: {} },
    { header: {}, query: {}, body: { organization_id: 'org-b' } },
  ];

  for (const mismatch of mismatches) {
    const request = {
      header(name) {
        const key = name.toLowerCase();
        if (key === 'authorization') return `Bearer ${organizationToken}`;
        if (key === 'x-organization-id') return mismatch.header['x-organization-id'];
        return undefined;
      },
      query: mismatch.query,
      body: mismatch.body,
    };

    await assert.rejects(
      resolveRequestOrganizationScope(request),
      (error) => error.statusCode === 403,
    );
  }
});

test('resolves organization scope from the token when no selector is supplied', async () => {
  pool.query = async () => ({ rowCount: 1, rows: [{}] });
  const request = {
    header(name) {
      return name.toLowerCase() === 'authorization' ? `Bearer ${organizationToken}` : undefined;
    },
    query: {},
    body: {},
  };

  const scope = await resolveRequestOrganizationScope(request);
  assert.equal(scope.organizationId, 'org-a');
});

test('binds the authenticated organization into the request tenant header', async () => {
  pool.query = async () => ({ rowCount: 1, rows: [{}] });
  const request = {
    headers: {},
    header(name) {
      return name.toLowerCase() === 'authorization' ? `Bearer ${organizationToken}` : undefined;
    },
    query: {},
    body: { organization_id: 'org-a' },
  };
  let forwardedError;

  await requireOrganizationScope(request, {}, (error) => { forwardedError = error; });

  assert.equal(forwardedError, undefined);
  assert.equal(request.headers['x-organization-id'], 'org-a');
  assert.equal(request.body.organization_id, 'org-a');
});
