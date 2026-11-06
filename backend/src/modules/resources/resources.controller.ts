import type { NextFunction, Request, Response } from 'express';
import { PERMISSION_MODULES } from '../users/permissions.js';
import { resolveRequestOrganizationScope } from '../../utils/requestScope.js';
import { AppError } from '../../utils/AppError.js';
import {
  listResourceLanguages,
  listResourceLabels,
  listResourceTranslations,
  saveResourceLabels,
  type ResourceLabelInput,
} from './resources.repository.js';

const DEFAULT_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'te', name: 'Telugu' },
  { code: 'ta', name: 'Tamil' },
  { code: 'kn', name: 'Kannada' },
  { code: 'hi', name: 'Hindi' },
];

export async function getLanguagesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const codes = await listResourceLanguages(organizationId);
    const names = new Map(DEFAULT_LANGUAGES.map((language) => [language.code, language.name]));
    return res.json(codes.map((code) => ({ code, name: names.get(code) ?? code.toUpperCase() })));
  } catch (error) {
    return next(error);
  }
}

export async function getScreensHandler(_req: Request, res: Response) {
  return res.json(PERMISSION_MODULES.filter((module) => module.code !== 'resources'));
}

export async function getLabelsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const screenCode = String(req.query.screenCode ?? '').trim();
    const languageCode = String(req.query.languageCode ?? '').trim();
    if (!screenCode || !languageCode) {
      throw new AppError('Screen and language are required.', 400);
    }
    const { organizationId } = await resolveRequestOrganizationScope(req);
    return res.json(await listResourceLabels(organizationId, screenCode, languageCode));
  } catch (error) {
    return next(error);
  }
}

export async function getTranslationsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const languageCode = String(req.query.languageCode ?? '').trim();
    if (!languageCode) throw new AppError('Language is required.', 400);
    const { organizationId } = await resolveRequestOrganizationScope(req);
    return res.json(await listResourceTranslations(organizationId, languageCode));
  } catch (error) {
    return next(error);
  }
}

export async function saveLabelsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const labels = req.body?.labels;
    if (!Array.isArray(labels) || labels.length === 0 || labels.length > 5000) {
      throw new AppError('Provide between 1 and 5000 resource labels.', 400);
    }

    const allowedScreens = new Set(PERMISSION_MODULES.map((module) => module.code));
    const normalized: ResourceLabelInput[] = labels.map((label: unknown) => {
      if (!label || typeof label !== 'object' || Array.isArray(label)) {
        throw new AppError('Each resource label must be an object.', 400);
      }
      const input = label as Record<string, unknown>;
      const screenCode = String(input.screenCode ?? '').trim();
      const languageCode = String(input.languageCode ?? '').trim().toLowerCase();
      const resourceKey = String(input.resourceKey ?? '').trim();
      const displayName = String(input.displayName ?? resourceKey).trim();
      const resourceValue = String(input.resourceValue ?? '');
      if (!allowedScreens.has(screenCode) || !/^[a-z]{2,3}([_-][a-zA-Z0-9]+)*$/.test(languageCode) || !resourceKey || !displayName) {
        throw new AppError('Each label needs a screen, valid language code, resource key, and display name.', 400);
      }
      return { screenCode, languageCode, resourceKey, displayName, resourceValue };
    });

    await saveResourceLabels(organizationId, normalized);
    return res.json({ saved: normalized.length });
  } catch (error) {
    return next(error);
  }
}