import assert from 'node:assert/strict';
import test from 'node:test';

const { getPostgresDiagnosticCode } = await import(
  '../src/modules/register/register.controller.ts'
);

test('registration diagnostic code exposes only PostgreSQL SQLSTATE values', () => {
  assert.equal(
    getPostgresDiagnosticCode({ code: '23514', severity: 'ERROR' }),
    '23514',
  );
  assert.equal(
    getPostgresDiagnosticCode({ code: 'ECONNREFUSED' }),
    undefined,
  );
  assert.equal(
    getPostgresDiagnosticCode({ code: '23514' }),
    undefined,
  );
});
