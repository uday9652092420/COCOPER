BEGIN;

INSERT INTO public.currency_catalog (code, name, symbol, decimal_places, is_active)
VALUES ('INR', 'Indian Rupee', '₹', 2, TRUE)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  symbol = EXCLUDED.symbol,
  decimal_places = EXCLUDED.decimal_places,
  is_active = TRUE;

INSERT INTO public.finance_currencies
  (organization_id, code, name, symbol, decimal_places, is_active)
SELECT o.id, 'INR', 'Indian Rupee', '₹', 2, TRUE
FROM public.organizations o
ON CONFLICT (organization_id, code) DO UPDATE SET
  name = EXCLUDED.name,
  symbol = EXCLUDED.symbol,
  decimal_places = EXCLUDED.decimal_places,
  is_active = TRUE;

UPDATE public.finance_currencies
SET is_active = FALSE
WHERE code <> 'INR';

UPDATE public.finance_bank_accounts ba
SET currency_id = inr.id
FROM public.finance_currencies inr
WHERE inr.organization_id = ba.organization_id
  AND inr.code = 'INR'
  AND ba.currency_id <> inr.id;

INSERT INTO public.finance_settings
  (organization_id, base_currency_id)
SELECT inr.organization_id, inr.id
FROM public.finance_currencies inr
WHERE inr.code = 'INR'
ON CONFLICT (organization_id) DO UPDATE SET
  base_currency_id = EXCLUDED.base_currency_id,
  updated_at = NOW();

CREATE OR REPLACE FUNCTION public.finance_seed_organization_currencies()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  inr_currency_id UUID;
BEGIN
  INSERT INTO public.finance_currencies
    (organization_id, code, name, symbol, decimal_places, is_active)
  VALUES (NEW.id, 'INR', 'Indian Rupee', '₹', 2, TRUE)
  ON CONFLICT (organization_id, code) DO UPDATE SET
    name = EXCLUDED.name,
    symbol = EXCLUDED.symbol,
    decimal_places = EXCLUDED.decimal_places,
    is_active = TRUE
  RETURNING id INTO inr_currency_id;

  INSERT INTO public.finance_settings (organization_id, base_currency_id)
  VALUES (NEW.id, inr_currency_id)
  ON CONFLICT (organization_id) DO UPDATE SET
    base_currency_id = EXCLUDED.base_currency_id,
    updated_at = NOW();

  RETURN NEW;
END;
$$;

COMMIT;
