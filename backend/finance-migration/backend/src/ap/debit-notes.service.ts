/**
 * File: backend/src/ap/debit-notes.service.ts
 * Purpose: Service layer for Debit Notes - DB-integrated implementations.
 */

import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { CreateDebitNoteDto } from './dto/create-debit-note.dto'
import { UpdateDebitNoteDto } from './dto/update-debit-note.dto'
import { DatabaseService } from '../database/database.service'

/**
 * DebitNotesService
 * Purpose: Encapsulate Debit Note operations (CRUD and posting) using raw SQL and transactions.
 */
@Injectable()
export class DebitNotesService {
  private readonly logger = new Logger(DebitNotesService.name)

  /**
   * Constructor
   * @param db - DatabaseService expected to expose query(sql, params) and getClient() for transactions
   */
  constructor(private readonly db: DatabaseService) {}

  /**
   * getDebitNotes - Fetch list of debit notes with optional filters.
   * @param filters - supplierId, branchId, status, date range
   */
  async getDebitNotes(filters?: Record<string, any>) {
    const conditions: string[] = []
    const params: any[] = []
    let idx = 1

    if (filters?.supplierId) {
      conditions.push(`supplier_id = ${idx++}`)
      params.push(filters.supplierId)
    }
    if (filters?.branchId) {
      conditions.push(`branch_id = ${idx++}`)
      params.push(filters.branchId)
    }
    if (filters?.status) {
      conditions.push(`status = ${idx++}`)
      params.push(filters.status)
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const sql = `
      SELECT id, supplier_id, branch_id, note_no, note_date, total_amount, currency, status, reason, created_at
      FROM ap_debit_note
      ${where}
      ORDER BY note_date DESC, created_at DESC
      LIMIT ${idx++} OFFSET ${idx++}
    `
    const limit = filters?.limit ?? 100
    const offset = filters?.offset ?? 0
    params.push(limit, offset)

    try {
      const res = await this.db.query(sql, params)
      return res.rows
    } catch (err) {
      this.logger.error('getDebitNotes failed', err)
      throw new HttpException('Failed to fetch debit notes', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  /**
   * getDebitNote - Fetch a single debit note including lines.
   * @param id - debit note id
   */
  async getDebitNote(id: string) {
    try {
      const hdr = await this.db.query(
        `SELECT id, supplier_id, branch_id, note_no, note_date, total_amount, currency, status, reason, created_at
         FROM ap_debit_note WHERE id = $1`,
        [id]
      )

      if (!hdr.rows.length) {
        throw new HttpException('Debit note not found', HttpStatus.NOT_FOUND)
      }

      const lines = await this.db.query(
        `SELECT id, debit_note_id, description, account_id, quantity, unit_price, line_total, created_at
         FROM ap_debit_note_line WHERE debit_note_id = $1 ORDER BY created_at`,
        [id]
      )

      return { ...hdr.rows[0], lines: lines.rows }
    } catch (err) {
      if (err instanceof HttpException) throw err
      this.logger.error(`getDebitNote ${id} failed`, err)
      throw new HttpException('Failed to fetch debit note', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  /**
   * createDebitNote - Create a new debit note (header + lines) within a DB transaction.
   * @param payload - CreateDebitNoteDto
   */
  async createDebitNote(payload: CreateDebitNoteDto) {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')

      const insertHdrSql = `
        INSERT INTO ap_debit_note
          (supplier_id, branch_id, note_no, note_date, total_amount, currency, status, reason, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING *
      `
      const now = new Date()
      const hdrRes = await client.query(insertHdrSql, [
        payload.supplier_id,
        payload.branch_id ?? null,
        payload.note_no,
        payload.note_date,
        payload.total_amount,
        payload.currency ?? 'AED',
        payload.status ?? 'Draft',
        payload.reason ?? null,
        now,
      ])
      const note = hdrRes.rows[0]

      if (payload.lines && payload.lines.length) {
        const insertLineSql = `
          INSERT INTO ap_debit_note_line
            (debit_note_id, description, account_id, quantity, unit_price, line_total, created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7)
        `
        for (const line of payload.lines) {
          await client.query(insertLineSql, [
            note.id,
            line.description ?? null,
            line.account_id ?? null,
            line.quantity ?? 1,
            line.unit_price ?? 0,
            line.line_total ?? ((line.quantity ?? 1) * (line.unit_price ?? 0)),
            now,
          ])
        }
      }

      await client.query('COMMIT')
      return this.getDebitNote(note.id)
    } catch (err) {
      await client.query('ROLLBACK')
      this.logger.error('createDebitNote failed', err)
      throw new HttpException('Failed to create debit note', HttpStatus.INTERNAL_SERVER_ERROR)
    } finally {
      client.release()
    }
  }

  /**
   * updateDebitNote - Update an existing debit note and optionally replace lines (transactional).
   * @param id - debit note id
   * @param payload - UpdateDebitNoteDto
   */
  async updateDebitNote(id: string, payload: UpdateDebitNoteDto) {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')

      const fields: string[] = []
      const params: any[] = []
      let idx = 1
      const allowed = ['supplier_id', 'branch_id', 'note_no', 'note_date', 'total_amount', 'currency', 'status', 'reason']
      for (const key of allowed) {
        if ((payload as any)[key] !== undefined) {
          fields.push(`${key} = ${idx++}`)
          params.push((payload as any)[key])
        }
      }

      if (fields.length) {
        const sql = `UPDATE ap_debit_note SET ${fields.join(', ')} WHERE id = ${idx} RETURNING *`
        params.push(id)
        await client.query(sql, params)
      }

      if (payload.lines) {
        await client.query(`DELETE FROM ap_debit_note_line WHERE debit_note_id = $1`, [id])
        const insertLineSql = `
          INSERT INTO ap_debit_note_line
            (debit_note_id, description, account_id, quantity, unit_price, line_total, created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7)
        `
        const now = new Date()
        for (const line of payload.lines) {
          await client.query(insertLineSql, [
            id,
            line.description ?? null,
            line.account_id ?? null,
            line.quantity ?? 1,
            line.unit_price ?? 0,
            line.line_total ?? ((line.quantity ?? 1) * (line.unit_price ?? 0)),
            now,
          ])
        }
      }

      await client.query('COMMIT')
      return this.getDebitNote(id)
    } catch (err) {
      await client.query('ROLLBACK')
      this.logger.error(`updateDebitNote ${id} failed`, err)
      throw new HttpException('Failed to update debit note', HttpStatus.INTERNAL_SERVER_ERROR)
    } finally {
      client.release()
    }
  }

  /**
   * postDebitNote - Post a debit note by setting status to 'Posted'.
   * Note: Ledger posting should be handled by DB function if available; this just marks the note as Posted.
   * @param id - debit note id
   */
  async postDebitNote(id: string) {
    try {
      await this.db.query(`UPDATE ap_debit_note SET status = 'Posted' WHERE id = $1`, [id])
      // Optional: integrators can add ledger entry insertion here if supplier_ledger exists
      return { success: true }
    } catch (err) {
      this.logger.error(`postDebitNote ${id} failed`, err)
      throw new HttpException('Failed to post debit note', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  /**
   * deleteDebitNote - Soft-void a debit note by setting status = 'Voided'
   * @param id - debit note id
   */
  async deleteDebitNote(id: string) {
    try {
      await this.db.query(`UPDATE ap_debit_note SET status = 'Voided' WHERE id = $1`, [id])
      return { success: true }
    } catch (err) {
      this.logger.error(`deleteDebitNote ${id} failed`, err)
      throw new HttpException('Failed to delete/void debit note', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }
}