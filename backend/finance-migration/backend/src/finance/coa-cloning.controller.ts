/**
 * File: backend/src/finance/coa-cloning.controller.ts
 * Purpose: REST API endpoints for Chart of Accounts cloning and validation
 *
 * Endpoints:
 * - POST /api/finance/coa/business-units: Create BU with auto COA cloning
 * - POST /api/finance/coa/clone: Manual COA cloning for existing BU
 * - GET /api/finance/coa/validate-balance: Validate journal balance
 * - GET /api/finance/coa/account-eligibility: Check account transaction eligibility
 * - GET /api/finance/coa/summary: Get COA summary by BU
 * - GET /api/finance/coa/hierarchy: Get hierarchical COA for UI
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
import { CoaCloningService } from './coa-cloning.service';

@Controller('api/finance/coa')
export class CoaCloningController {
    private readonly logger = new Logger(CoaCloningController.name);

    constructor(private readonly coaService: CoaCloningService) {}

    /**
     * CREATE BUSINESS UNIT WITH AUTOMATIC COA CLONING
     * 
     * POST /api/finance/coa/business-units
     */
    @Post('business-units')
    async createBusinessUnitWithCoa(@Body() request: any) {
        try {
            this.logger.log(`Creating business unit: ${request.code}`);

            const response = await this.coaService.createBusinessUnitWithCoa(request);

            return {
                status: 'success',
                data: response,
                statusCode: HttpStatus.CREATED,
            };

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Error creating business unit: ${errorMessage}`);

            throw new HttpException(
                {
                    status: 'error',
                    message: errorMessage || 'Failed to create business unit with COA',
                    errorCode: 'BU_CREATION_FAILED',
                },
                HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    /**
     * MANUAL COA CLONING
     * 
     * POST /api/finance/coa/clone
     */
    @Post('clone')
    async cloneCoaForBusinessUnit(
        @Body()
        request: {
            business_unit_id: string;
            org_id: string;
            template_id?: string;
        }
    ) {
        try {
            this.logger.log(
                `Manual COA cloning for BU: ${request.business_unit_id}`
            );

            const result = await this.coaService.cloneCoaForBusinessUnit(
                request.business_unit_id,
                request.org_id,
                request.template_id
            );

            return {
                status: 'success',
                data: result,
                statusCode: HttpStatus.OK,
            };

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Error cloning COA: ${errorMessage}`);

            throw new HttpException(
                {
                    status: 'error',
                    message: errorMessage || 'Failed to clone COA',
                    errorCode: 'COA_CLONING_FAILED',
                },
                HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    /**
     * VALIDATE JOURNAL ENTRY BALANCE
     * 
     * GET /api/finance/coa/validate-balance?journalId=xxx&orgId=yyy
     */
    @Get('validate-balance')
    async validateJournalBalance(
        @Query('journalId') journalId: string,
        @Query('orgId') orgId: string
    ) {
        try {
            if (!journalId || !orgId) {
                throw new HttpException(
                    {
                        status: 'error',
                        message: 'journalId and orgId are required',
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            const result = await this.coaService.validateJournalEntryBalance(
                journalId,
                orgId
            );

            return {
                status: 'success',
                data: result,
                statusCode: HttpStatus.OK,
            };

        } catch (error) {
            if (error instanceof HttpException) {
                throw error;
            }

            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Error validating balance: ${errorMessage}`);
            throw new HttpException(
                {
                    status: 'error',
                    message: errorMessage || 'Failed to validate balance',
                    errorCode: 'BALANCE_VALIDATION_FAILED',
                },
                HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    /**
     * CHECK ACCOUNT ELIGIBILITY
     * 
     * GET /api/finance/coa/account-eligibility?accountId=xxx
     */
    @Get('account-eligibility')
    async checkAccountEligibility(@Query('accountId') accountId: string) {
        try {
            if (!accountId) {
                throw new HttpException(
                    {
                        status: 'error',
                        message: 'accountId is required',
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            const result = await this.coaService.validateAccountTransactionEligibility(
                accountId
            );

            return {
                status: 'success',
                data: result,
                statusCode: HttpStatus.OK,
            };

        } catch (error) {
            if (error instanceof HttpException) {
                throw error;
            }

            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Error checking eligibility: ${errorMessage}`);
            throw new HttpException(
                {
                    status: 'error',
                    message: errorMessage || 'Failed to check eligibility',
                    errorCode: 'ELIGIBILITY_CHECK_FAILED',
                },
                HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    /**
     * GET COA SUMMARY
     * 
     * GET /api/finance/coa/summary?businessUnitId=xxx
     */
    @Get('summary')
    async getCoaSummary(@Query('businessUnitId') businessUnitId: string) {
        try {
            if (!businessUnitId) {
                throw new HttpException(
                    {
                        status: 'error',
                        message: 'businessUnitId is required',
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            const result = await this.coaService.getCoaSummary(businessUnitId);

            return {
                status: 'success',
                data: result,
                statusCode: HttpStatus.OK,
            };

        } catch (error) {
            if (error instanceof HttpException) {
                throw error;
            }

            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Error getting COA summary: ${errorMessage}`);
            throw new HttpException(
                {
                    status: 'error',
                    message: errorMessage || 'Failed to get COA summary',
                    errorCode: 'COA_SUMMARY_FAILED',
                },
                HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    /**
     * GET HIERARCHICAL COA
     * 
     * GET /api/finance/coa/hierarchy?businessUnitId=xxx
     */
    @Get('hierarchy')
    async getCoaHierarchy(@Query('businessUnitId') businessUnitId: string) {
        try {
            if (!businessUnitId) {
                throw new HttpException(
                    {
                        status: 'error',
                        message: 'businessUnitId is required',
                    },
                    HttpStatus.BAD_REQUEST
                );
            }

            const result = await this.coaService.getCoaHierarchy(businessUnitId);

            return {
                status: 'success',
                data: result,
                statusCode: HttpStatus.OK,
            };

        } catch (error) {
            if (error instanceof HttpException) {
                throw error;
            }

            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Error getting COA hierarchy: ${errorMessage}`);
            throw new HttpException(
                {
                    status: 'error',
                    message: errorMessage || 'Failed to get COA hierarchy',
                    errorCode: 'COA_HIERARCHY_FAILED',
                },
                HttpStatus.INTERNAL_SERVER_ERROR
            );
        }
    }

    /**
     * HEALTH CHECK
     * 
     * GET /api/finance/coa/health
     */
    @Get('health')
    async healthCheck() {
        try {
            return {
                status: 'ok',
                message: 'COA cloning service is operational',
                timestamp: new Date().toISOString(),
            };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.logger.error(`Health check failed: ${errorMessage}`);
            return {
                status: 'error',
                message: 'COA cloning service is not operational',
                error: errorMessage,
                timestamp: new Date().toISOString(),
            };
        }
    }
}
