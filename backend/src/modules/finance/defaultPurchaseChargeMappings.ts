import type { PoolClient } from 'pg';

export async function provisionPurchaseChargeAccountMappings(
  client: PoolClient,
  businessUnitId: string,
): Promise<void> {
  await client.query(
    `INSERT INTO public.account_mappings (
       account_mapping_id,
       account_type,
       account_id,
       business_unit_id
     )
     SELECT defaults.account_mapping_id, defaults.account_type, NULL, $1
     FROM (VALUES
       (44, 'Loading Cost'),
       (45, 'Market Cess'),
       (46, 'Bags & Sticks'),
       (47, 'Freight')
     ) AS defaults(account_mapping_id, account_type)
     ON CONFLICT (business_unit_id, account_mapping_id) DO NOTHING`,
    [businessUnitId],
  );
}
