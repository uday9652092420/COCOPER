BEGIN;

UPDATE resources
SET resource_value = regexp_replace(resource_value, '\m(fiscal|financial)\M', 'Finacal', 'gi'),
    updated_at = NOW()
WHERE menu_id = 3011
  AND lower(language_code) LIKE 'en%'
  AND resource_key IN (
    'financeSettingsPageTitle',
    'financeSettingsPageDescription',
    'newFiscalYearButton',
    'failedLoadFiscalYears',
    'failedSaveFiscalYears',
    'loadingFiscalYears',
    'noFiscalYearsMatched',
    'noFiscalYearsDefined',
    'cannotEditLockedFiscalYear',
    'viewFiscalYearTooltip',
    'viewFiscalYearTitle',
    'editFiscalYearTitle',
    'createFiscalYearTitle',
    'createFiscalYearDescription',
    'enterFiscalYearName',
    'saveFiscalYearButton'
  )
  AND resource_value ~* '\m(fiscal|financial)\M';

UPDATE resources_meta
SET resource_value = regexp_replace(resource_value, '\m(fiscal|financial)\M', 'Finacal', 'gi')
WHERE menu_id = 3011
  AND lower(language_code) LIKE 'en%'
  AND resource_key IN (
    'financeSettingsPageTitle',
    'financeSettingsPageDescription',
    'newFiscalYearButton',
    'failedLoadFiscalYears',
    'failedSaveFiscalYears',
    'loadingFiscalYears',
    'noFiscalYearsMatched',
    'noFiscalYearsDefined',
    'cannotEditLockedFiscalYear',
    'viewFiscalYearTooltip',
    'viewFiscalYearTitle',
    'editFiscalYearTitle',
    'createFiscalYearTitle',
    'createFiscalYearDescription',
    'enterFiscalYearName',
    'saveFiscalYearButton'
  )
  AND resource_value ~* '\m(fiscal|financial)\M';

COMMIT;