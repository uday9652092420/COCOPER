/**
 * File: src/services/journalEntryProcApi.ts
 * Purpose: Journal Entry API wrapper using stored procedures when available.
 *
 * Notes:
 * - Mirrors Purchase Invoice pattern: uses ERP_API adapter if present.
 * - Falls back to REST endpoints in journalEntriesApi when adapter is absent.
 */

import { ERP_API } from './api'
import {
  getJournalEntries,
  getJournalEntryById,
  saveJournalEntry,
  updateJournalEntry,
  deleteJournalEntry,
  JournalEntryPayload,
   type JournalEntriesListOptions,
} from './journalEntriesApi'

/**
 * journalEntryProcApi
 * Purpose: Expose CRUD helpers for journal entries via stored procedure adapter when available.
 */
async function getEntries(options?: string | { businessUnitId?: string; limit?: number; offset?: number; fiscalYearId?: string }): Promise<JournalEntryPayload[]>
async function getEntries(options?: string | JournalEntriesListOptions): Promise<JournalEntryPayload[]>
async function getEntries(
  options?: string | { orgId?: string; businessUnitId?: string; limit?: number; offset?: number; fiscalYearId?: string; signal?: AbortSignal }
): Promise<JournalEntryPayload[]> {
  try {
    const res = await (ERP_API as any).finance?.getJournalEntries?.(options)
    if (Array.isArray(res)) return res
  } catch (err) {
    console.warn('journalEntryProcApi.getEntries failed', err)
  }
  const fallback = await getJournalEntries(options)
  return Array.isArray(fallback) ? fallback : []
}

export const journalEntryProcApi = {
  /**
   * getEntries - fetch all journal entries
   */
  getEntries,

  /**
   * getEntry - fetch a single journal entry by id
   */
  async getEntry(id: string): Promise<JournalEntryPayload | null> {
    return getJournalEntryById(id)
  },

  /**
   * saveEntry - create a new journal entry
   */
  async saveEntry(payload: JournalEntryPayload): Promise<JournalEntryPayload> {
    const normalizedPayload = {
      ...payload,
      fiscal_year_id: (payload as any).fiscal_year_id ?? (payload as any).fiscalYearId ?? null,
    }

    try {
      const res = await (ERP_API as any).finance?.saveJournalEntry?.(normalizedPayload)
      if (res) return res  // ✅ Only return if we got valid data from ERP_API
    } catch (err) {
      console.warn('journalEntryProcApi.saveEntry failed', err)
    }
    return saveJournalEntry(normalizedPayload)  // ✅ Fallback always executes if ERP_API unavailable
  },

  /**
   * updateEntry - update an existing journal entry
   */
  async updateEntry(id: string, payload: JournalEntryPayload): Promise<JournalEntryPayload> {
    const normalizedPayload = {
      ...payload,
      fiscal_year_id: (payload as any).fiscal_year_id ?? (payload as any).fiscalYearId ?? null,
    }

    return updateJournalEntry(id, normalizedPayload)
  },

  /**
   * deleteEntry - delete a journal entry by id
   */
  async deleteEntry(id: string): Promise<void> {
    try {
      const res = await (ERP_API as any).finance?.deleteJournalEntry?.(id)
      if (res !== undefined) return  // ✅ Only return if ERP_API actually executed
    } catch (err) {
      console.warn('journalEntryProcApi.deleteEntry failed', err)
    }
    await deleteJournalEntry(id)  // ✅ Fallback to REST API
  }
}
