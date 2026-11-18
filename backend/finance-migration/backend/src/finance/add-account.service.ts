/**
 * File: backend/src/finance/add-account.service.ts
 * Purpose: Service for adding new Chart of Accounts with hierarchical validation
 *
 * Key Features:
 * - Parent-child hierarchy validation (Group → Sub Group → Account)
 * - Account code validation with format: Prefix + Number (e.g., AS1140)
 * - Account number range validation per account type
 * - Parent account filtering by org_id, business_unit_id, account_type, is_active
 * - Uniqueness enforcement on (org_id, business_unit_id, code)
 * - Does NOT insert into coa_template_accounts
 * - Only inserts into chart_of_accounts
 */

import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  buildParentAccountOptionsQuery,
  validateParentAccountSelection,
  type ParentAccountRecord,
  type ParentAccountScope,
} from './parent-account-rules';

/**
 * Account Type metadata with prefix and valid number ranges
 */
interface AccountTypeMetadata {
  name: string;
  prefix: string;
  start: number;
  end: number;
}

/**
 * Account Type with ID for API response
 */
interface AccountType extends AccountTypeMetadata {
  id: string;
}

/**
 * Sub Account Type (UI-only classification)
 */
type SubAccountType = 'Group' | 'Sub Group' | 'Account';

/**
 * Request DTO for adding new account
 */
interface AddAccountRequest {
  org_id: string;
  business_unit_id: string;
  account_type: string; // e.g., 'Assets', 'Liabilities'
  sub_account_type: SubAccountType; // 'Group', 'Sub Group', 'Account'
  account_number: number; // Numeric part (e.g., 1140)
  name_en: string;
  name_ar?: string;
  description?: string;
  parent_id?: string | null; // Required for Sub Group & Account
  is_active?: boolean;
  currency_code?: string;
}

/**
 * Response DTO for add account operation
 */
interface AddAccountResponse {
  success: boolean;
  account_id?: string;
  code?: string;
  message: string;
  errors?: string[];
}

/**
 * Validation error details
 */
interface ValidationError {
  field: string;
  message: string;
}

@Injectable()
export class AddAccountService {
  private readonly logger = new Logger(AddAccountService.name);

  /**
   * Account type metadata lookup
   */
  private readonly ACCOUNT_TYPES: Record<string, AccountTypeMetadata> = {
    'Assets': { name: 'Assets', prefix: 'AS', start: 1000, end: 2999 },
    'Liabilities': { name: 'Liabilities', prefix: 'LB', start: 3000, end: 4999 },
    'Equity': { name: 'Equity', prefix: 'EQ', start: 5000, end: 5999 },
    'Income': { name: 'Income', prefix: 'IN', start: 6000, end: 6999 },
    'Expenses': { name: 'Expenses', prefix: 'EX', start: 7000, end: 8999 },
    'Other Accounts': { name: 'Other Accounts', prefix: 'OA', start: 9000, end: 9999 },
  };

  constructor(private readonly database: DatabaseService) {}

  /**
   * Add a new account to the Chart of Accounts
   *
   * @param request - Account creation request
   * @returns Promise with success/failure response
   */
  async addAccount(request: AddAccountRequest): Promise<AddAccountResponse> {
    try {
      this.logger.log(`[AddAccountService] Adding account: ${request.account_type} - ${request.account_number}`);

      // ========== VALIDATION ==========
      const validationErrors = this.validateRequest(request);
      if (validationErrors.length > 0) {
        this.logger.warn(`[AddAccountService] Validation errors: ${JSON.stringify(validationErrors)}`);
        return {
          success: false,
          message: 'Validation failed',
          errors: validationErrors.map((e) => `${e.field}: ${e.message}`),
        };
      }

      // ========== HIERARCHY VALIDATION ==========
      const hierarchyError = await this.validateHierarchy(request);
      if (hierarchyError) {
        this.logger.warn(`[AddAccountService] Hierarchy validation failed: ${hierarchyError}`);
        return {
          success: false,
          message: hierarchyError,
          errors: [hierarchyError],
        };
      }

      // ========== GENERATE ACCOUNT CODE ==========
      const accountType = this.ACCOUNT_TYPES[request.account_type];
      const accountCode = `${accountType.prefix}${request.account_number}`;

      // ========== CHECK UNIQUENESS ==========
      const existingAccount = await this.checkAccountUniqueness(
        request.org_id,
        request.business_unit_id,
        accountCode
      );
      if (existingAccount) {
        this.logger.warn(`[AddAccountService] Account code already exists: ${accountCode}`);
        return {
          success: false,
          message: `Account code ${accountCode} already exists for this organization and business unit`,
          errors: [`Code uniqueness violation: ${accountCode}`],
        };
      }

      // ========== INSERT ACCOUNT ==========
      const accountId = await this.insertAccount({
        ...request,
        code: accountCode,
      });

      this.logger.log(`[AddAccountService] Account created successfully: ${accountId}`);
      return {
        success: true,
        account_id: accountId,
        code: accountCode,
        message: `Account ${accountCode} - ${request.name_en} created successfully`,
      };
    } catch (err: any) {
      this.logger.error(`[AddAccountService] Error adding account: ${err.message}`, err.stack);
      return {
        success: false,
        message: `Failed to add account: ${err.message}`,
        errors: [err.message],
      };
    }
  }

  /**
   * Validate the request payload
   *
   * @param request - Account creation request
   * @returns Array of validation errors (empty if valid)
   */
  private validateRequest(request: AddAccountRequest): ValidationError[] {
    const errors: ValidationError[] = [];

    // Check organization ID
    if (!request.org_id || request.org_id.trim() === '') {
      errors.push({ field: 'org_id', message: 'Organization ID is required' });
    }

    // Check business unit ID
    if (!request.business_unit_id || request.business_unit_id.trim() === '') {
      errors.push({ field: 'business_unit_id', message: 'Business Unit ID is required' });
    }

    if (
      request.parent_id !== null &&
      request.parent_id !== undefined &&
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(request.parent_id)
    ) {
      errors.push({ field: 'parent_id', message: 'Parent Account ID must be a valid UUID' });
    }

    // Check account type
    if (!request.account_type || !this.ACCOUNT_TYPES[request.account_type]) {
      errors.push({ field: 'account_type', message: `Invalid account type: ${request.account_type}` });
    }

    // Check sub account type
    if (!request.sub_account_type || !['Group', 'Sub Group', 'Account'].includes(request.sub_account_type)) {
      errors.push({ field: 'sub_account_type', message: 'Sub Account Type must be Group, Sub Group, or Account' });
    }

    // Check account number
    if (request.account_number === undefined || request.account_number === null) {
      errors.push({ field: 'account_number', message: 'Account number is required' });
    } else {
      const accountType = this.ACCOUNT_TYPES[request.account_type];
      if (accountType && (request.account_number < accountType.start || request.account_number > accountType.end)) {
        errors.push({
          field: 'account_number',
          message: `Account number ${request.account_number} is outside valid range (${accountType.start}-${accountType.end}) for ${request.account_type}`,
        });
      }
    }

    // Check name
    if (!request.name_en || request.name_en.trim() === '') {
      errors.push({ field: 'name_en', message: 'Account name (English) is required' });
    }

    return errors;
  }

  /**
   * Validate parent-child hierarchy rules
   *
   * Rules:
   * - Group: parent_id must be NULL, is_group = true
   * - Sub Group: parent must be a Group (is_group = true)
   * - Account: parent must be a Sub Group (is_group = true, with a Group parent)
   *
   * @param request - Account creation request
   * @returns Error message if validation fails, null if valid
   */
  private async validateHierarchy(request: AddAccountRequest): Promise<string | null> {
    const { sub_account_type, parent_id, account_type, business_unit_id, org_id } = request;
    const scope: ParentAccountScope = { org_id, business_unit_id, account_type };
    const parentAccount = parent_id ? await this.getAccountById(parent_id) : null;
    const parentGroup = sub_account_type === 'Account' && parentAccount?.parent_id
      ? await this.getAccountById(parentAccount.parent_id)
      : null;

    return validateParentAccountSelection(sub_account_type, parentAccount, scope, parentGroup, parent_id);
  }

  /**
   * Get account by ID
   *
   * @param accountId - Account UUID
   * @returns Account details or null if not found
   */
  private async getAccountById(accountId: string): Promise<ParentAccountRecord | null> {
    try {
      const query = `
        SELECT 
          id,
          org_id,
          business_unit_id,
          code,
          name_en,
          account_type,
          parent_id,
          is_group,
          is_active
        FROM chart_of_accounts
        WHERE id = $1
      `;
      const result = await this.database.query(query, [accountId]);
      return result.rows[0] || null;
    } catch (err: any) {
      this.logger.error(`[AddAccountService] Error fetching account ${accountId}: ${err.message}`);
      throw err;
    }
  }

  /**
   * Check if account code already exists
   *
   * @param org_id - Organization ID
   * @param business_unit_id - Business Unit ID
   * @param code - Account code
   * @returns Account if exists, null otherwise
   */
  private async checkAccountUniqueness(org_id: string, business_unit_id: string, code: string): Promise<any> {
    try {
      const query = `
        SELECT id
        FROM chart_of_accounts
        WHERE org_id = $1 
          AND business_unit_id = $2 
          AND code = $3
      `;
      const result = await this.database.query(query, [org_id, business_unit_id, code]);
      return result.rows[0] || null;
    } catch (err: any) {
      this.logger.error(`[AddAccountService] Error checking account uniqueness: ${err.message}`);
      throw err;
    }
  }

  /**
   * Insert new account into chart_of_accounts using stored procedure
   *
   * Stored Procedure: insert_chart_of_account
   * Handles:
   * - Organization and Business Unit validation
   * - Hierarchy validation (Group -> Sub Group -> Account)
   * - Code uniqueness check
   * - Setting is_group flag based on account type
   * - Setting normal_balance based on account type
   *
   * @param request - Account creation request with generated code
   * @returns Account ID
   */
  private async insertAccount(request: AddAccountRequest & { code: string }): Promise<string> {
    try {
      // Use stored procedure for account insertion with full validation
      const query = `
        SELECT * FROM insert_chart_of_account(
          $1::UUID,      -- p_org_id
          $2::UUID,      -- p_business_unit_id
          $3::VARCHAR,   -- p_account_type
          $4::VARCHAR,   -- p_sub_account_type
          $5::VARCHAR,   -- p_code
          $6::VARCHAR,   -- p_name_en
          $7::VARCHAR,   -- p_name_ar
          $8::UUID,      -- p_parent_id
          $9::BOOLEAN,   -- p_is_active
          $10::VARCHAR,  -- p_currency_code
          $11::TEXT      -- p_description
        )
      `;

      this.logger.log(`[AddAccountService] Calling stored procedure insert_chart_of_account for code: ${request.code}`);

      const result = await this.database.query(query, [
        request.org_id,
        request.business_unit_id,
        request.account_type,
        request.sub_account_type,
        request.code,
        request.name_en,
        request.name_ar || null,
        request.parent_id || null,
        request.is_active !== false, // Default to true
        request.currency_code || 'USD',
        request.description || null,
      ]);

      const row = result.rows[0];
      
      // Check if procedure returned an error
      if (!row || !row.account_id) {
        const errorMsg = row?.message || 'Failed to insert account - unknown error';
        this.logger.error(`[AddAccountService] Stored procedure error: ${errorMsg}`);
        throw new Error(errorMsg);
      }

      this.logger.log(
        `[AddAccountService] Account inserted successfully: ${row.account_id} (${row.account_code})`
      );

      return row.account_id;
    } catch (err: any) {
      this.logger.error(`[AddAccountService] Error inserting account: ${err.message}`, err.stack);
      throw err;
    }
  }

  /**
   * Get account types for UI dropdown
   * Loads from coa_template_accounts (default template)
   *
   * @returns Array of unique account types
   */
  async getAccountTypesForDropdown(): Promise<string[]> {
    try {
      const query = `
        SELECT DISTINCT account_type
        FROM coa_template_accounts
        WHERE template_id = (
          SELECT id FROM coa_templates WHERE is_default = true
        )
        ORDER BY account_type ASC
      `;
      const result = await this.database.query(query);
      return result.rows.map((row) => row.account_type);
    } catch (err: any) {
      this.logger.error(`[AddAccountService] Error fetching account types: ${err.message}`);
      throw err;
    }
  }

  /**
   * Get account types with metadata from coa_template_accounts
   * Used for API response with full account type details
   *
   * @returns Array of account types with id, name, prefix, start, end
   */
  async getAccountTypesWithMetadata(): Promise<AccountType[]> {
    try {
      // First, get distinct account types from the database
      const query = `
        SELECT DISTINCT account_type
        FROM coa_template_accounts
        WHERE template_id = (
          SELECT id FROM coa_templates WHERE is_default = true
        )
        ORDER BY account_type ASC
      `;
      const result = await this.database.query(query);
      const dbTypes = result.rows.map((row) => row.account_type);

      // Map database types to metadata using hardcoded mapping and add id
      return dbTypes
        .map((type: string) => {
          const metadata = this.ACCOUNT_TYPES[type];
          if (!metadata) return null;
          return {
            id: type,
            ...metadata
          } as AccountType;
        })
        .filter((item: AccountType | null) => item !== null) as AccountType[];
    } catch (err: any) {
      this.logger.error(
        `[AddAccountService] Error fetching account types with metadata: ${err.message}`
      );
      throw err;
    }
  }

  /**
   * Get parent accounts for dropdown filtering
   *
   * @param org_id - Organization ID
   * @param business_unit_id - Business Unit ID
   * @param account_type - Account type filter
   * @param sub_account_type - Sub Account Type filter (to determine parent level)
   * @returns Array of valid parent accounts
   */
  async getParentAccountsForDropdown(
    org_id: string,
    business_unit_id: string,
    account_type: string,
    sub_account_type: SubAccountType
  ): Promise<any[]> {
    try {
      const query = buildParentAccountOptionsQuery(sub_account_type);
      if (!query) return [];

      const result = await this.database.query(query, [org_id, business_unit_id, account_type]);
      this.logger.log(`[AddAccountService] Parent accounts query returned ${result.rows.length} accounts for ${sub_account_type}`);
      return result.rows;
    } catch (err: any) {
      this.logger.error(
        `[AddAccountService] Error fetching parent accounts: ${err.message}`
      );
      throw err;
    }
  }

  /**
   * Validate if an account number is within the valid range for its type
   *
   * @param accountType - Account type
   * @param accountNumber - Numeric part
   * @returns true if valid, false otherwise
   */
  isAccountNumberValid(accountType: string, accountNumber: number): boolean {
    const metadata = this.ACCOUNT_TYPES[accountType];
    if (!metadata) return false;
    return accountNumber >= metadata.start && accountNumber <= metadata.end;
  }

  /**
   * Get account type metadata (prefix, range)
   *
   * @param accountType - Account type name
   * @returns Metadata object or null if not found
   */
  getAccountTypeMetadata(accountType: string): AccountTypeMetadata | null {
    return this.ACCOUNT_TYPES[accountType] || null;
  }

  /**
   * Update an existing Chart of Accounts entry
   * Uses update_chart_of_account stored procedure for validation and update
   *
   * Allowed updates:
   * - name_en, name_ar
   * - description
   * - is_active
   * - currency_code
   *
   * Immutable fields (cannot be changed):
   * - code
   * - account_type
   * - sub_account_type
   * - hierarchy structure
   *
   * @param accountId - Account UUID to update
   * @param orgId - Organization ID
   * @param businessUnitId - Business Unit ID
   * @param nameEn - English name (required)
   * @param nameAr - Arabic name (optional)
   * @param description - Account description (optional)
   * @param isActive - Active status (optional, defaults to true)
   * @param currencyCode - Currency code (optional, defaults to USD)
   * @returns Success object with account details or error
   * @throws Error if update fails
   */
  async editAccount(
    accountId: string,
    orgId: string,
    businessUnitId: string,
    nameEn: string,
    nameAr?: string,
    isActive: boolean = true,
    currencyCode: string = 'USD',
    description?: string,
    parentId?: string | null,
    accountNumber?: number,
    accountType?: string,
    subAccountType?: string
  ): Promise<{ success: boolean; message: string; account_id?: string; code?: string; account_type?: string; sub_account_type?: string; is_group?: boolean; normal_balance?: string }> {
    try {
      this.logger.log(
        `[AddAccountService] Updating account: ${accountId} (${nameEn})`
      );

      // Validate required fields
      if (!accountId || !orgId || !businessUnitId || !nameEn) {
        throw new Error('Missing required fields: accountId, orgId, businessUnitId, nameEn');
      }

      // Call stored procedure for update
      const query = `
        SELECT * FROM update_chart_of_account(
          $1::UUID,      -- p_account_id
          $2::UUID,      -- p_org_id
          $3::UUID,      -- p_business_unit_id
          $4::VARCHAR,   -- p_name_en
          $5::VARCHAR,   -- p_name_ar
          $6::BOOLEAN,   -- p_is_active
          $7::VARCHAR,   -- p_currency_code
          $8::TEXT       -- p_description
        )
      `;

      this.logger.log(
        `[AddAccountService] Calling stored procedure update_chart_of_account for account: ${accountId}`
      );

      const result = await this.database.query(query, [
        accountId,
        orgId,
        businessUnitId,
        nameEn.trim(),
        nameAr || null,
        isActive,
        currencyCode || 'USD',
        description || null,
      ]);

      const row = result.rows[0];

      // Check if procedure returned a valid result
      if (!row) {
        const errorMsg = 'Failed to update account - no response from database';
        this.logger.error(`[AddAccountService] Update failed: ${errorMsg}`);
        return {
          success: false,
          message: errorMsg,
        };
      }

      // If message contains "error" or is the only field, it's an error
      if (!row.account_id) {
        const errorMsg = row.message || 'Failed to update account - unknown error';
        this.logger.error(`[AddAccountService] Update failed: ${errorMsg}`);
        return {
          success: false,
          message: errorMsg,
        };
      }

      // Update parent_id, code, account_type, and is_group if provided
      if (parentId !== undefined || accountNumber !== undefined || accountType !== undefined || subAccountType !== undefined) {
        const updateFields: string[] = [];
        const updateParams: any[] = [accountId];
        let paramIndex = 2;

        this.logger.log(`[AddAccountService] Update condition check - parentId: ${parentId}, accountNumber: ${accountNumber}, accountType: ${accountType}, subAccountType: ${subAccountType}`);

        if (parentId !== undefined) {
          updateFields.push(`parent_id = $${paramIndex}`);
          updateParams.push(parentId);
          this.logger.log(`[AddAccountService] Adding parent_id update: ${parentId}`);
          paramIndex++;
        }

        if (accountNumber !== undefined && accountType !== undefined) {
          // Generate code with prefix
          const accountTypeData = this.ACCOUNT_TYPES[accountType];
          if (accountTypeData) {
            const code = `${accountTypeData.prefix}${accountNumber}`;
            updateFields.push(`code = $${paramIndex}`);
            updateParams.push(code);
            this.logger.log(`[AddAccountService] Adding code update with prefix: ${code}`);
            paramIndex++;
          }
        } else if (accountNumber !== undefined) {
          // Fallback if accountType is not provided (should not happen)
          updateFields.push(`code = $${paramIndex}`);
          updateParams.push(String(accountNumber));
          this.logger.log(`[AddAccountService] Adding code update without prefix: ${accountNumber}`);
          paramIndex++;
        }

        if (accountType !== undefined) {
          updateFields.push(`account_type = $${paramIndex}`);
          updateParams.push(accountType);
          this.logger.log(`[AddAccountService] Adding account_type update: ${accountType}`);
          paramIndex++;
        }

        if (subAccountType !== undefined) {
          // Set is_group to true for Group and Sub Group, false for Account
          const isGroup = subAccountType === 'Group' || subAccountType === 'Sub Group';
          updateFields.push(`is_group = $${paramIndex}`);
          updateParams.push(isGroup);
          this.logger.log(`[AddAccountService] Adding is_group update: ${isGroup} (subAccountType: ${subAccountType})`);
          paramIndex++;
        }

        if (updateFields.length > 0) {
          const updateQuery = `UPDATE chart_of_accounts SET ${updateFields.join(', ')} WHERE id = $1`;
          this.logger.log(`[AddAccountService] Update query: ${updateQuery}`);
          this.logger.log(`[AddAccountService] Update params: ${JSON.stringify(updateParams)}`);
          await this.database.query(updateQuery, updateParams);
          this.logger.log(`[AddAccountService] Updated parent_id, code, account_type, and/or is_group for account: ${accountId}`);
        }
      }

      this.logger.log(
        `[AddAccountService] Account updated successfully: ${row.account_id} (${row.account_code})`
      );

      return {
        success: true,
        message: row.message,
        account_id: row.account_id,
        code: row.account_code,
        is_group: row.is_group_flag,
        normal_balance: row.normal_balance_val,
      };
    } catch (err: any) {
      this.logger.error(`[AddAccountService] Error updating account: ${err.message}`, err.stack);
      return {
        success: false,
        message: `Error updating account: ${err.message}`,
      };
    }
  }

  /**
   * Derive sub_account_type from is_group and parent_id
   * @param isGroup - Whether account is a group
   * @param parentId - Parent account ID
   * @returns sub_account_type: 'Group', 'Sub Group', or 'Account'
   */
  private getSubAccountType(isGroup: boolean, parentId: string | null): string {
    if (isGroup) {
      // If is_group = true, it could be either Group or Sub Group
      // Group: parent_id IS NULL
      // Sub Group: parent_id IS NOT NULL
      return parentId ? 'Sub Group' : 'Group';
    } else {
      // If is_group = false, it must be an Account
      return 'Account';
    }
  }

  /**
   * Get account by ID (for loading in edit mode)
   *
   * @param accountId - Account UUID
   * @param orgId - Organization ID (for security)
   * @returns Account details or null
   */
  async getAccountForEdit(accountId: string, orgId: string): Promise<any | null> {
    try {
      const query = `
        SELECT
          id,
          org_id,
          business_unit_id,
          code,
          name_en,
          name_ar,
          account_type,
          parent_id,
          is_group,
          is_active,
          currency_code,
          description,
          is_cloned_from_template
        FROM chart_of_accounts
        WHERE id = $1 AND (org_id = $2 OR org_id IS NULL)
      `;

      const result = await this.database.query(query, [accountId, orgId]);
      const account = result.rows[0];
      
      if (!account) {
        return null;
      }

      // Add derived sub_account_type based on is_group and parent_id
      return {
        ...account,
        sub_account_type: this.getSubAccountType(account.is_group, account.parent_id)
      };
    } catch (err: any) {
      this.logger.error(`[AddAccountService] Error fetching account for edit: ${err.message}`);
      throw err;
    }
  }

  /**
   * Delete an account
   * Only allows deletion of newly created accounts without child accounts or transactions
   *
   * @param accountId - Account UUID
   * @param orgId - Organization ID
   * @param businessUnitId - Business Unit ID
   * @returns Result with success flag and message
   */
  async deleteAccount(
    accountId: string,
    orgId: string,
    businessUnitId: string
  ): Promise<{ success: boolean; message: string; code?: string }> {
    try {
      this.logger.log(
        `[AddAccountService] Deleting account: ${accountId}`
      );

      // Validate required fields
      if (!accountId || !orgId || !businessUnitId) {
        throw new Error('Missing required fields: accountId, orgId, businessUnitId');
      }

      // Call stored procedure for deletion
      const query = `
        SELECT * FROM delete_chart_of_account(
          $1::UUID,      -- p_account_id
          $2::UUID,      -- p_org_id
          $3::UUID       -- p_business_unit_id
        )
      `;

      this.logger.log(
        `[AddAccountService] Calling stored procedure delete_chart_of_account for account: ${accountId}`
      );

      const result = await this.database.query(query, [accountId, orgId, businessUnitId]);
      const row = result.rows[0];

      // Check if procedure returned success
      if (!row || !row.success) {
        const errorMsg = row?.message || 'Failed to delete account - unknown error';
        this.logger.error(`[AddAccountService] Delete failed: ${errorMsg}`);
        return {
          success: false,
          message: errorMsg,
        };
      }

      this.logger.log(
        `[AddAccountService] Account deleted successfully: ${row.account_id} (${row.account_code})`
      );

      return {
        success: true,
        message: row.message,
        code: row.account_code,
      };
    } catch (err: any) {
      this.logger.error(`[AddAccountService] Error deleting account: ${err.message}`, err.stack);
      return {
        success: false,
        message: `Error deleting account: ${err.message}`,
      };
    }
  }
}
