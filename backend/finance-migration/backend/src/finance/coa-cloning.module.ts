/**
 * File: backend/src/finance/coa-cloning.module.ts
 * Purpose: NestJS module for COA cloning functionality
 */

import { Module } from '@nestjs/common';
import { CoaCloningService } from './coa-cloning.service';
import { CoaCloningController } from './coa-cloning.controller';
import { AddAccountService } from './add-account.service';
import { AddAccountController } from './add-account.controller';
import { DatabaseModule } from '../database/database.module';

@Module({
    imports: [DatabaseModule],
    controllers: [CoaCloningController, AddAccountController],
    providers: [CoaCloningService, AddAccountService],
    exports: [CoaCloningService, AddAccountService], // Export for use in other modules
})
export class CoaCloningModule {}
