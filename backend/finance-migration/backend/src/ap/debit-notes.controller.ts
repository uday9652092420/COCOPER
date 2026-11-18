/**
 * File: backend/src/ap/debit-notes.controller.ts
 * Purpose: REST controller for Debit Notes API routes.
 *
 * Routes:
 *  - GET   /ap/debit-notes
 *  - GET   /ap/debit-notes/:id
 *  - POST  /ap/debit-notes
 *  - PUT   /ap/debit-notes/:id
 *  - POST  /ap/debit-notes/:id/post
 *  - DELETE /ap/debit-notes/:id
 */

import { Controller, Get, Post, Put, Delete, Body, Param, Query, HttpCode } from '@nestjs/common'
import { DebitNotesService } from './debit-notes.service'
import { CreateDebitNoteDto } from './dto/create-debit-note.dto'
import { UpdateDebitNoteDto } from './dto/update-debit-note.dto'

/**
 * DebitNotesController
 * Purpose: Define HTTP endpoints for debit note CRUD and actions.
 */
@Controller('ap/debit-notes')
export class DebitNotesController {
  constructor(private readonly debitNotesService: DebitNotesService) {}

  /**
   * list - GET /ap/debit-notes
   * Optional query params: supplierId, branchId, status, startDate, endDate
   */
  @Get()
  async list(@Query() query: any) {
    return this.debitNotesService.getDebitNotes(query)
  }

  /**
   * getOne - GET /ap/debit-notes/:id
   */
  @Get(':id')
  async getOne(@Param('id') id: string) {
    return this.debitNotesService.getDebitNote(id)
  }

  /**
   * create - POST /ap/debit-notes
   */
  @Post()
  async create(@Body() payload: CreateDebitNoteDto) {
    return this.debitNotesService.createDebitNote(payload)
  }

  /**
   * update - PUT /ap/debit-notes/:id
   */
  @Put(':id')
  async update(@Param('id') id: string, @Body() payload: UpdateDebitNoteDto) {
    return this.debitNotesService.updateDebitNote(id, payload)
  }

  /**
   * post - POST /ap/debit-notes/:id/post
   * Business action to post a debit note.
   */
  @Post(':id/post')
  @HttpCode(200)
  async postDebitNote(@Param('id') id: string) {
    return this.debitNotesService.postDebitNote(id)
  }

  /**
   * delete - DELETE /ap/debit-notes/:id
   */
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.debitNotesService.deleteDebitNote(id)
  }
}