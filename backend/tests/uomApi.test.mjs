import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';

process.env.JWT_SECRET = 'uom-api-test-secret';

const [
  { default: express },
  { pool },
  { generateAuthToken },
  { requireOrganizationScope },
  routes,
  { errorHandler },
] = await Promise.all([
  import('express'),
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/utils/requestScope.ts'),
  import('../src/modules/uom/uom.routes.ts'),
  import('../src/middleware/errorHandler.ts'),
]);
const {
  parseCreateUomInput,
  parseCreateUomConversionInput,
} = await import('../src/modules/uom/uom.validation.ts');

const originalQuery = pool.query;
const organizationA = '11111111-1111-4111-8111-111111111111';
const organizationB = '22222222-2222-4222-8222-222222222222';
const uomA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const uomB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const conversionId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const token = generateAuthToken({
  id: 'uom-user',
  username: 'uom-user',
  role: 'Manager',
  isSuperAdmin: false,
  organizationId: organizationA,
}).token;

test('conversion factor parsing retains eight decimal places without floating-point rounding', () => {
  const pair = { fromUomId: uomA, toUomId: uomB };
  assert.equal(
    parseCreateUomConversionInput({ ...pair, factor: 1e-8 }).factor,
    '0.00000001',
  );
  assert.equal(
    parseCreateUomConversionInput({ ...pair, factor: '9999999999.99999999' }).factor,
    '9999999999.99999999',
  );
  assert.throws(
    () => parseCreateUomConversionInput({ ...pair, factor: '0.123456789' }),
    (error) => error.statusCode === 400,
  );
});

test('UOM API model ignores Arabic name fields', () => {
  const parsed = parseCreateUomInput({
    name: 'Piece',
    nameAr: 'Arabic name',
    symbol: 'PC',
  });
  assert.equal(parsed.name, 'Piece');
  assert.equal('nameAr' in parsed, false);
});

function uomRow(id, name, symbol) {
  return {
    id,
    organization_id: organizationA,
    category_id: null,
    name,
    symbol,
    uom_type: 'Reference',
    conversion_ratio: '1.00000000',
    is_active: true,
    created_at: '2025-01-01T00:00:00.000Z',
    updated_at: '2025-01-01T00:00:00.000Z',
  };
}

function conversionRow(fromUomId = uomA, toUomId = uomB, factor = '12.00000000') {
  return {
    id: conversionId,
    organization_id: organizationA,
    from_uom_id: fromUomId,
    to_uom_id: toUomId,
    factor,
    is_active: true,
    created_at: '2025-01-01T00:00:00.000Z',
    updated_at: '2025-01-01T00:00:00.000Z',
  };
}

test('UOM routes enforce permissions and tenant scope and preserve conversion rules', async (context) => {
  const app = express();
  app.use(express.json());
  app.use('/api/inventory/uoms', requireOrganizationScope, routes.default);
  app.use(errorHandler);

  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(async () => {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api/inventory/uoms`;
  const headers = {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    'x-organization-id': organizationA,
  };
  let allowedPermissions = new Set();
  let dataQuery = async () => ({ rows: [], rowCount: 0 });
  const executedQueries = [];

  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (sql.includes('FROM user_permissions')) {
      const requested = values[1] ?? [];
      const allowed = requested.some((permission) => allowedPermissions.has(permission));
      return { rows: allowed ? [{}] : [], rowCount: allowed ? 1 : 0 };
    }
    executedQueries.push({ sql, values });
    return dataQuery(sql, values);
  };

  try {
    const deniedRead = await fetch(baseUrl, { headers });
    assert.equal(deniedRead.status, 403);
    assert.equal(executedQueries.length, 0);

    allowedPermissions = new Set(['uom.read']);
    const wrongOrganization = await fetch(`${baseUrl}?organization_id=${organizationB}`, { headers });
    assert.equal(wrongOrganization.status, 403);

    const spoofedBodyOrganization = await fetch(baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ organization_id: organizationB, name: 'Piece', symbol: 'PC' }),
    });
    assert.equal(spoofedBodyOrganization.status, 403);

    dataQuery = async (sql) => sql.includes('FROM uoms')
      ? { rows: [{ ...uomRow(uomA, 'Piece', 'PC'), name_ar: 'Legacy Arabic value' }], rowCount: 1 }
      : { rows: [], rowCount: 0 };
    const listResponse = await fetch(baseUrl, { headers });
    assert.equal(listResponse.status, 200);
    const listedUoms = await listResponse.json();
    assert.equal(listedUoms[0].name, 'Piece');
    assert.equal('nameAr' in listedUoms[0], false);
    assert.equal('name_ar' in listedUoms[0], false);
    assert.match(executedQueries.at(-1).sql, /FROM uoms\s+WHERE organization_id = \$1/);
    assert.doesNotMatch(executedQueries.at(-1).sql, /name_ar/);
    assert.deepEqual(executedQueries.at(-1).values, [organizationA]);

    const readOnlyCreate = await fetch(baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Piece', symbol: 'PC' }),
    });
    assert.equal(readOnlyCreate.status, 403);

    allowedPermissions = new Set(['uom.create']);
    const invalidFactor = await fetch(`${baseUrl}/conversions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fromUomId: uomA, toUomId: uomB, factor: 0 }),
    });
    assert.equal(invalidFactor.status, 400);
    const excessivePrecision = await fetch(`${baseUrl}/conversions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fromUomId: uomA, toUomId: uomB, factor: 0.123456789 }),
    });
    assert.equal(excessivePrecision.status, 400);

    dataQuery = async (sql) => {
      if (sql.includes('INSERT INTO uoms')) {
        throw Object.assign(new Error('duplicate key'), { code: '23505' });
      }
      return { rows: [], rowCount: 0 };
    };
    const duplicateUom = await fetch(baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Piece', symbol: 'PC' }),
    });
    assert.equal(duplicateUom.status, 409);

    dataQuery = async (sql, values) => {
      if (sql.includes('FROM uoms')) {
        const row = values[0] === uomA
          ? uomRow(uomA, 'Box', 'BOX')
          : uomRow(uomB, 'Piece', 'PC');
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO uom_conversions')) {
        throw Object.assign(new Error('duplicate key'), { code: '23505' });
      }
      return { rows: [], rowCount: 0 };
    };
    const duplicateConversion = await fetch(`${baseUrl}/conversions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fromUomId: uomA, toUomId: uomB, factor: 12 }),
    });
    assert.equal(duplicateConversion.status, 409);

    allowedPermissions = new Set(['uom.delete']);
    dataQuery = async (sql) => {
      if (sql.includes('FROM uoms')) return { rows: [uomRow(uomA, 'Box', 'BOX')], rowCount: 1 };
      if (sql.includes('FROM uom_conversions')) return { rows: [{}], rowCount: 1 };
      throw new Error(`Unexpected SQL in referenced-unit test: ${sql}`);
    };
    const referencedUnitDelete = await fetch(`${baseUrl}/${uomA}`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(referencedUnitDelete.status, 409);
    assert.equal(executedQueries.some(({ sql }) => sql.startsWith('DELETE FROM uoms')), false);

    allowedPermissions = new Set(['uom.read']);
    dataQuery = async (sql) => {
      if (sql.includes('FROM uoms')) return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 0 };
    };
    const crossOrganizationUnit = await fetch(`${baseUrl}/${uomA}`, { headers });
    assert.equal(crossOrganizationUnit.status, 404);
    assert.deepEqual(executedQueries.at(-1).values, [uomA, organizationA]);

    allowedPermissions = new Set(['uom.edit']);
    const updatedFromId = uomB;
    const updatedToId = uomA;
    dataQuery = async (sql, values) => {
      if (sql.includes('FROM uom_conversions')) {
        return { rows: [conversionRow()], rowCount: 1 };
      }
      if (sql.includes('FROM uoms')) {
        return {
          rows: [uomRow(values[0], values[0] === uomA ? 'Box' : 'Piece', values[0] === uomA ? 'BOX' : 'PC')],
          rowCount: 1,
        };
      }
      if (sql.startsWith('UPDATE uom_conversions')) {
        assert.match(sql, /from_uom_id = \$3/);
        assert.match(sql, /to_uom_id = \$4/);
        assert.deepEqual(values.slice(2, 4), [updatedFromId, updatedToId]);
        return {
          rows: [conversionRow(updatedFromId, updatedToId, '24.00000000')],
          rowCount: 1,
        };
      }
      throw new Error(`Unexpected SQL in conversion-update test: ${sql}`);
    };
    const updatedConversionResponse = await fetch(`${baseUrl}/conversions/${conversionId}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        fromUomId: updatedFromId,
        toUomId: updatedToId,
        factor: 24,
      }),
    });
    assert.equal(updatedConversionResponse.status, 200);
    const updatedConversion = await updatedConversionResponse.json();
    assert.equal(updatedConversion.fromUomId, updatedFromId);
    assert.equal(updatedConversion.toUomId, updatedToId);
    assert.equal(updatedConversion.factor, '24.00000000');
  } finally {
    pool.query = originalQuery;
  }
});
