/**
 * File: backend/src/finance/add-account.controller.ts
 * Purpose: REST API endpoints for adding new Chart of Accounts
 *
 * Endpoints:
 * - POST /api/finance/coa/accounts - Add a new account
 * - GET /api/finance/coa/account-types-dropdown - Get account types for UI
 * - GET /api/finance/coa/parent-accounts - Get parent accounts for dropdown
 */

import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { AddAccountService } from './add-account.service';

/**
 * Request DTO for adding new account
 */
interface AddAccountRequest {
  org_id: string;
  business_unit_id: string;
  account_type: string;
  sub_account_type: 'Group' | 'Sub Group' | 'Account';
  account_number: number;
  name_en: string;
  name_ar?: string;
  parent_id?: string | null;
  is_active?: boolean;
  currency_code?: string;
}

@Controller('api/finance/coa')
export class AddAccountController {
  private readonly logger = new Logger(AddAccountController.name);

  constructor(private readonly addAccountService: AddAccountService) {}

  /**
   * Add a new Chart of Account
   *
   * POST /api/finance/coa/accounts
   *
   * Request Body:
   * {
   *   "org_id": "uuid",
   *   "business_unit_id": "uuid",
   *   "account_type": "Assets",
   *   "sub_account_type": "Account",
   *   "account_number": 1140,
   *   "name_en": "Bank Account - USD",
   *   "name_ar": "حساب البنك - دولار",
   *   "parent_id": "uuid",
   *   "is_active": true,
   *   "currency_code": "USD"
   * }
   *
   * Response (Success):
   * {
   *   "status": "success",
   *   "statusCode": 201,
   *   "data": {
   *     "account_id": "uuid",
   *     "code": "AS1140",
   *     "message": "Account AS1140 - Bank Account - USD created successfully"
   *   }
   * }
   *
   * Response (Validation Error):
   * {
   *   "status": "error",
   *   "statusCode": 400,
   *   "message": "Validation failed",
   *   "errors": [
   *     "account_number: Account number 1140 is outside valid range (1000-2999) for Assets"
   *   ]
   * }
   */
  @Post('accounts')
  async addAccount(@Body() request: AddAccountRequest) {
    try {
      this.logger.log(
        `[AddAccountController] POST /api/finance/coa/accounts - Adding account: ${request.account_type} ${request.account_number}`
      );

      // Validate request structure
      if (!request.org_id || !request.business_unit_id || !request.account_type || !request.sub_account_type) {
        throw new HttpException(
          {
            status: 'error',
            message: 'Missing required fields: org_id, business_unit_id, account_type, sub_account_type',
            errorCode: 'INVALID_REQUEST',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      // Call service to add account
      const response = await this.addAccountService.addAccount(request);

      // Handle service-level validation errors
      if (!response.success) {
        this.logger.warn(`[AddAccountController] Add account failed: ${response.message}`);
        throw new HttpException(
          {
            status: 'error',
            message: response.message,
            errors: response.errors,
            errorCode: 'ACCOUNT_CREATION_FAILED',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      // Success response
      this.logger.log(
        `[AddAccountController] Account created successfully: ${response.code}`
      );
      return {
        status: 'success',
        statusCode: HttpStatus.CREATED,
        data: {
          account_id: response.account_id,
          code: response.code,
          message: response.message,
        },
      };
    } catch (error) {
      // If already an HttpException, re-throw it
      if (error instanceof HttpException) {
        throw error;
      }

      // Otherwise, wrap in HttpException
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`[AddAccountController] Unexpected error adding account: ${errorMessage}`, error);

      throw new HttpException(
        {
          status: 'error',
          message: `Failed to add account: ${errorMessage}`,
          errorCode: 'ACCOUNT_CREATION_ERROR',
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Get Account Types for UI dropdown
   * Loads from coa_template_accounts (default template)
   *
   * GET /api/finance/coa/account-types-dropdown
   *
   * Response:
   * {
   *   "status": "success",
   *   "data": [
   *     {"id": "Assets", "name": "Assets", "prefix": "AS", "start": 1000, "end": 2999},
   *     ...
   *   ]
   * }
   */
  @Get('account-types-dropdown')
  async getAccountTypesDropdown() {
    try {
      this.logger.log(
        '[AddAccountController] GET /api/finance/coa/account-types-dropdown'
      );

      // Fetch account types with full metadata from database
      const accountTypes = await this.addAccountService.getAccountTypesWithMetadata();

      return {
        status: 'success',
        data: accountTypes,
        message: 'Account types retrieved successfully from coa_template_accounts',
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`[AddAccountController] Error fetching account types: ${errorMessage}`);

      throw new HttpException(
        {
          status: 'error',
          message: `Failed to fetch account types: ${errorMessage}`,
          errorCode: 'ACCOUNT_TYPES_FETCH_ERROR',
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Get Parent Accounts for UI dropdown
   * Filters by org_id, business_unit_id, account_type, is_active
   *
   * GET /api/finance/coa/parent-accounts?org_id=<uuid>&business_unit_id=<uuid>&account_type=Assets&sub_account_type=Account
   *
   * Query Parameters:
   * - org_id (required): Organization ID
   * - business_unit_id (required): Business Unit ID
   * - account_type (required): Account type filter
   * - sub_account_type (required): Sub Account Type (Group, Sub Group, Account)
   *
   * Response (for Account sub-type; options are Sub Groups):
   * {
   *   "status": "success",
   *   "data": [
   *     {
   *       "id": "uuid",
   *       "code": "AS1100",
   *       "name_en": "Current Assets",
   *       "account_type": "Assets",
   *       "is_group": true,
   *       "parent_id": "group-uuid"
   *     },
   *     ...
   *   ],
   *   "message": "Parent accounts retrieved successfully"
   * }
   */
  @Get('parent-accounts')
  async getParentAccounts(
    @Query('org_id') orgId: string,
    @Query('business_unit_id') businessUnitId: string,
    @Query('account_type') accountType: string,
    @Query('sub_account_type') subAccountType: string
  ) {
    try {
      this.logger.log(
        `[AddAccountController] GET /api/finance/coa/parent-accounts - org_id=${orgId}, business_unit_id=${businessUnitId}, account_type=${accountType}, sub_account_type=${subAccountType}`
      );

      // Validate required query parameters
      if (!orgId || !businessUnitId || !accountType || !subAccountType) {
        throw new HttpException(
          {
            status: 'error',
            message: 'Missing required query parameters: org_id, business_unit_id, account_type, sub_account_type',
            errorCode: 'MISSING_QUERY_PARAMS',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      // Validate sub_account_type
      if (!['Group', 'Sub Group', 'Account'].includes(subAccountType)) {
        throw new HttpException(
          {
            status: 'error',
            message: 'Invalid sub_account_type. Must be: Group, Sub Group, or Account',
            errorCode: 'INVALID_SUB_ACCOUNT_TYPE',
          },
          HttpStatus.BAD_REQUEST
        );
      }

      const parentAccounts = await this.addAccountService.getParentAccountsForDropdown(
        orgId,
        businessUnitId,
        accountType,
        subAccountType as 'Group' | 'Sub Group' | 'Account'
      );

      return {
        status: 'success',
        data: parentAccounts,
        count: parentAccounts.length,
        message: `${parentAccounts.length} parent accounts retrieved successfully`,
      };
    } catch (error) {
      // If already an HttpException, re-throw it
      if (error instanceof HttpException) {
        throw error;
      }

      // Otherwise, wrap in HttpException
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`[AddAccountController] Error fetching parent accounts: ${errorMessage}`);

      throw new HttpException(
        {
          status: 'error',
          message: `Failed to fetch parent accounts: ${errorMessage}`,
          errorCode: 'PARENT_ACCOUNTS_FETCH_ERROR',
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }
}
