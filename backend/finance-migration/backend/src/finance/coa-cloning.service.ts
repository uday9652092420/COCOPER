/**
 * File: backend/src/finance/coa-cloning.service.ts
 * Purpose: Service layer for Chart of Accounts cloning with automatic business unit integration
 *
 * Responsibilities:
 * - Coordinate COA cloning from templates
 * - Validate business unit and organization
 * - Handle error cases and logging
 * - Provide API contracts for UI consumption
 */

import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { Logger } from '@nestjs/common';

interface CreateBusinessUnitWithCoaRequest {
    code: string;
    org_id: string;
    name: string;
    name_ar?: string;
    registration_number?: string;
    vat_number?: string;
    building_no?: string;
    street_name?: string;
    street_ar?: string;
    district?: string;
    district_ar?: string;
    city?: string;
    postal_code?: string;
    country?: string;
    email?: string;
    phone?: string;
    is_active?: boolean;
    reports_logo?: string;
    dashboard_logo?: string;
    reports_footer?: string;
    files?: any[];
    business_category?: string;
    environment?: 'SANDBOX' | 'SIM' | 'PROD';
    coa_template_id?: string; // Optional: use specific template or default
}

interface CreateBusinessUnitWithCoaResponse {
    business_unit_id: string;
    business_unit_code: string;
    business_unit_name: string;
    organization_id: string;
    organization_name: string;
    coa_cloned: boolean;
    total_accounts: number;
    message: string;
    created_at: Date;
}

interface CoaCloneResult {
    cloned_account_count: number;
    success: boolean;
    message: string;
}

interface JournalEntryValidation {
    is_balanced: boolean;
    total_debit: number;
    total_credit: number;
    variance: number;
    message: string;
}

interface AccountTransactionEligibility {
    is_eligible: boolean;
    message: string;
}

interface CoaSummary {
    account_type: string;
    total_accounts: number;
    group_accounts: number;
    leaf_accounts: number;
}

interface CoaHierarchyNode {
    account_id: string;
    code: string;
    name: string;
    account_type: string;
    is_group: boolean;
    parent_id: string | null;
    hierarchy_level: number;
    normal_balance: string;
}

@Injectable()
export class CoaCloningService {
    private readonly logger = new Logger(CoaCloningService.name);

    constructor(private readonly database: DatabaseService) {}

    /**
     * CREATE BUSINESS UNIT WITH AUTOMATIC COA CLONING
     * 
     * Orchestrates the entire flow:
     * 1. Validates organization exists
     * 2. Creates business unit
     * 3. Automatically clones default COA template
     * 4. Returns comprehensive response
     * 
     * @param request Business unit creation request
     * @returns Response with COA cloning status
     * @throws Error if organization not found or cloning fails
     */
    async createBusinessUnitWithCoa(
        request: CreateBusinessUnitWithCoaRequest
    ): Promise<CreateBusinessUnitWithCoaResponse> {
        this.logger.log(`Creating business unit: ${request.code} for org: ${request.org_id}`);

        try {
            // Step 1: Validate organization exists
            const orgExists = await this.validateOrganization(request.org_id);
            if (!orgExists) {
                throw new Error(`Organization not found: ${request.org_id}`);
            }

            this.logger.log(`Organization validated: ${request.org_id}`);

            // Step 2: Call stored procedure that handles BU creation + COA cloning
            this.logger.log(`Calling sp_create_business_unit_with_coa with params:`, {
                code: request.code,
                org_id: request.org_id,
                name: request.name,
                name_ar: request.name_ar,
                street_name: request.street_name,
                street_ar: request.street_ar,
                district: request.district,
                district_ar: request.district_ar,
                is_active: request.is_active,
                business_category: request.business_category,
                environment: request.environment
            });

            const result = await this.database.query<CreateBusinessUnitWithCoaResponse>(
                'SELECT * FROM sp_create_business_unit_with_coa($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)',
                [
                    request.code,
                    request.org_id,
                    request.name,
                    request.name_ar || null,
                    request.registration_number || null,
                    request.vat_number || null,
                    request.building_no || null,
                    request.street_name || null,
                    request.street_ar || null,
                    request.district || null,
                    request.district_ar || null,
                    request.city || null,
                    request.postal_code || null,
                    request.country || null,
                    request.email || null,
                    request.phone || null,
                    request.is_active ?? true,
                    request.reports_logo || null,
                    request.dashboard_logo || null,
                    request.reports_footer || null,
                    request.files ? JSON.stringify(request.files) : '[]',
                    request.business_category || null,
                    request.environment || 'SANDBOX',
                    request.coa_template_id || null
                ]
            );

            this.logger.log(`sp_create_business_unit_with_coa returned rows: ${result.rows?.length}`);

            if (!result || !result.rows || result.rows.length === 0) {
                throw new Error('Failed to create business unit');
            }

            const response = result.rows[0];
            this.logger.log(`Response from stored procedure:`, response);

            if (response.coa_cloned) {
                this.logger.log(
                    `✓ Business unit created successfully: ${response.business_unit_code} ` +
                    `with ${response.total_accounts} COA accounts cloned`
                );
            } else {
                this.logger.warn(
                    `⚠ Business unit created (${response.business_unit_code}) ` +
                    `but COA cloning failed: ${response.message}`
                );
            }

            return response;

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const errorStack = error instanceof Error ? error.stack : '';
            this.logger.error(
                `Failed to create business unit with COA: ${errorMessage}`,
                errorStack
            );
            throw error;
        }
    }

    /**
     * MANUAL COA CLONING (if Business Unit already exists)
     * 
     * Clones COA template to existing business unit.
     * Useful if initial cloning failed or for manual triggers.
     * 
     * @param businessUnitId ID of business unit
     * @param orgId Organization ID (for validation)
     * @param templateId Optional: specific template ID (uses default if not provided)
     * @returns Clone result with account count
     */
    async cloneCoaForBusinessUnit(
        businessUnitId: string,
        orgId: string,
        templateId?: string
    ): Promise<CoaCloneResult> {
        this.logger.log(
            `Manually cloning COA for business unit: ${businessUnitId} from template: ${templateId || 'DEFAULT'}`
        );

        try {
            const result = await this.database.query<CoaCloneResult>(
                'SELECT * FROM fn_clone_coa_for_business_unit($1, $2, $3)',
                [businessUnitId, orgId, templateId || null]
            );

            if (!result || !result.rows || result.rows.length === 0) {
                throw new Error('COA cloning query returned no results');
            }

            const cloneResult = result.rows[0];

            if (cloneResult.success) {
                this.logger.log(
                    `✓ COA cloned successfully: ${cloneResult.cloned_account_count} accounts`
                );
            } else {
                this.logger.error(
                    `✗ COA cloning failed: ${cloneResult.message}`
                );
            }

            return cloneResult;

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const errorStack = error instanceof Error ? error.stack : '';
            this.logger.error(
                `Error cloning COA: ${errorMessage}`,
                errorStack
            );
            throw error;
        }
    }

    /**
     * VALIDATE JOURNAL ENTRY BALANCE
     * 
     * Ensures debit = credit before posting.
     * Called before posting journal entries to prevent unbalanced entries.
     * 
     * @param journalId Journal entry ID
     * @param orgId Organization ID
     * @returns Validation result with balances and variance
     */
    async validateJournalEntryBalance(
        journalId: string,
        orgId: string
    ): Promise<JournalEntryValidation> {
        this.logger.debug(`Validating journal entry balance: ${journalId}`);

        try {
            const result = await this.database.query<JournalEntryValidation>(
                'SELECT * FROM fn_validate_journal_entry_balance($1, $2)',
                [journalId, orgId]
            );

            if (!result || !result.rows || result.rows.length === 0) {
                throw new Error('Balance validation query returned no results');
            }

            return result.rows[0];

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const errorStack = error instanceof Error ? error.stack : '';
            this.logger.error(
                `Error validating balance: ${errorMessage}`,
                errorStack
            );
            throw error;
        }
    }

    /**
     * CHECK ACCOUNT ELIGIBILITY FOR TRANSACTION
     * 
     * Validates that account:
     * - Is NOT a group account (group accounts cannot be transacted)
     * - IS active
     * 
     * @param accountId Chart of accounts ID
     * @returns Eligibility status
     */
    async validateAccountTransactionEligibility(
        accountId: string
    ): Promise<AccountTransactionEligibility> {
        this.logger.debug(`Validating account eligibility: ${accountId}`);

        try {
            const result = await this.database.query<AccountTransactionEligibility>(
                'SELECT * FROM fn_validate_account_transaction_eligibility($1)',
                [accountId]
            );

            if (!result || !result.rows || result.rows.length === 0) {
                throw new Error('Eligibility validation query returned no results');
            }

            return result.rows[0];

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const errorStack = error instanceof Error ? error.stack : '';
            this.logger.error(
                `Error validating account eligibility: ${errorMessage}`,
                errorStack
            );
            throw error;
        }
    }

    /**
     * GET COA SUMMARY BY BUSINESS UNIT
     * 
     * Returns account distribution summary:
     * - Total accounts by type
     * - Count of group vs. leaf accounts
     * 
     * Useful for UI dashboards and reports.
     * 
     * @param businessUnitId Business unit ID
     * @returns Array of account summaries by type
     */
    async getCoaSummary(businessUnitId: string): Promise<CoaSummary[]> {
        this.logger.debug(`Getting COA summary for business unit: ${businessUnitId}`);

        try {
            const result = await this.database.query<CoaSummary>(
                'SELECT * FROM fn_get_coa_summary($1)',
                [businessUnitId]
            );

            if (!result || !result.rows) {
                return [];
            }

            return result.rows;

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const errorStack = error instanceof Error ? error.stack : '';
            this.logger.error(
                `Error getting COA summary: ${errorMessage}`,
                errorStack
            );
            throw error;
        }
    }

    /**
     * GET HIERARCHICAL COA FOR UI
     * 
     * Returns complete hierarchical structure of Chart of Accounts.
     * Structured as tree for UI display in Finance module.
     * 
     * @param businessUnitId Business unit ID
     * @returns Hierarchical list of accounts with parent-child relationships
     */
    async getCoaHierarchy(businessUnitId: string): Promise<CoaHierarchyNode[]> {
        this.logger.debug(`Getting COA hierarchy for business unit: ${businessUnitId}`);

        try {
            const result = await this.database.query<CoaHierarchyNode>(
                'SELECT * FROM fn_get_coa_hierarchy($1)',
                [businessUnitId]
            );

            if (!result || !result.rows) {
                return [];
            }

            return result.rows;

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            const errorStack = error instanceof Error ? error.stack : '';
            this.logger.error(
                `Error getting COA hierarchy: ${errorMessage}`,
                errorStack
            );
            throw error;
        }
    }

    /**
     * PRIVATE: Validate Organization Exists
     * 
     * @param orgId Organization ID
     * @returns true if organization exists
     */
    private async validateOrganization(orgId: string): Promise<boolean> {
        try {
            const result = await this.database.query<{ id: string }>(
                'SELECT id FROM organizations WHERE id = $1',
                [orgId]
            );

            return result && result.rows && result.rows.length > 0;

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.warn(`Error validating organization: ${errorMessage}`);
            return false;
        }
    }

    /**
     * PRIVATE: Validate Business Unit Exists
     * 
     * @param buId Business unit ID
     * @param orgId Organization ID (for ownership check)
     * @returns true if business unit exists and belongs to org
     */
    private async validateBusinessUnit(buId: string, orgId: string): Promise<boolean> {
        try {
            const result = await this.database.query<{ id: string }>(
                'SELECT id FROM business_units WHERE id = $1 AND org_id = $2',
                [buId, orgId]
            );

            return result && result.rows && result.rows.length > 0;

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.warn(`Error validating business unit: ${errorMessage}`);
            return false;
        }
    }

    /**
     * DIAGNOSTIC: Check if COA already cloned
     * 
     * Returns count of cloned accounts for a business unit.
     * Useful for checking idempotency.
     * 
     * @param businessUnitId Business unit ID
     * @returns Count of cloned accounts
     */
    async getClonedAccountCount(businessUnitId: string): Promise<number> {
        try {
            const result = await this.database.query<{ count: number }>(
                'SELECT COUNT(*)::int as count FROM chart_of_accounts WHERE business_unit_id = $1 AND is_cloned_from_template = TRUE',
                [businessUnitId]
            );

            return result && result.rows && result.rows.length > 0 ? result.rows[0].count : 0;

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Error checking cloned account count: ${errorMessage}`);
            return 0;
        }
    }
}
