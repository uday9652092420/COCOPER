/**
 * @file organization.controller.ts
 * @description Controller for the Organization Master module.
 */

import type { NextFunction, Request, Response } from 'express';
import {
  deleteOrganizationDocument as deleteOrganizationDocumentService,
  getOrganizationById as getOrganizationByIdService,
  getOrganizationDocument as getOrganizationDocumentService,
  listOrganizationDocuments as listOrganizationDocumentsService,
  listOrganizations as listOrganizationsService,
  updateOrganization as updateOrganizationService,
  upsertOrganizationDocument as upsertOrganizationDocumentService,
} from './organization.service.js';
import { validateOrganizationPayload } from './organization.validation.js';
import { AppError } from '../../utils/AppError.js';
import { verifyAuthToken } from '../auth/auth.token.js';

interface OrganizationParams {
  id: string;
}

/**
 * GET /api/organizations/me
 *
 * Returns the currently logged-in organization.
 *
 * The organization id can be supplied through the `x-organization-id`
 * header or the `organizationId` query parameter. When neither is
 * provided, the most recently created organization is returned.
 */
export async function getCurrentOrganizationHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authorization = req.header('authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const claims = token ? await verifyAuthToken(token) : null;
    if (token && !claims) {
      return next(new AppError('A valid Bearer token is required', 401));
    }
    const requestedOrganizationId =
      req.header('x-organization-id') ||
      (req.query.organizationId as string | undefined);
    const organizationId = claims && !claims.isSuperAdmin
      ? claims.organizationId ?? undefined
      : requestedOrganizationId;

    if (organizationId) {
      const row = await getOrganizationByIdService(organizationId, organizationId);

      if (row) {
        return res.status(200).json(row);
      }

      // A super-admin can retain an organization id from a previous database
      // session. Recover by using the current default instead of failing the
      // application bootstrap on a stale selection.
      if (claims?.isSuperAdmin) {
        return next(new AppError('Organization not found', 404));
      } else {
        return next(new AppError('Organization not found', 404));
      }
    }

    return next(new AppError('Organization ID is required', 400));
  } catch (error) {
    return next(
      new AppError('Failed to retrieve organization', 500, {
        cause: error,
      })
    );
  }
}

export async function listOrganizationsHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const organizationId = req.header('x-organization-id');
    if (!organizationId) return next(new AppError('Organization ID is required', 400));
    const rows = await listOrganizationsService(organizationId);
    return res.status(200).json(rows);
  } catch (error) {
    return next(
      new AppError('Failed to list organizations', 500, {
        cause: error,
      })
    );
  }
}

export async function getOrganizationHandler(
  req: Request<OrganizationParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const organizationId = req.header('x-organization-id');
    if (!organizationId || organizationId !== req.params.id) {
      return next(new AppError('Organization not found', 404));
    }
    const row = await getOrganizationByIdService(req.params.id, organizationId);

    if (!row) {
      return next(new AppError('Organization not found', 404));
    }

    return res.status(200).json(row);
  } catch (error) {
    return next(
      new AppError('Failed to retrieve organization', 500, {
        cause: error,
      })
    );
  }
}

export async function updateOrganizationHandler(
  req: Request<OrganizationParams>,
  res: Response,
  next: NextFunction
) {
  const payload = req.body;

  const errors = validateOrganizationPayload(payload);

  if (errors) {
    return next(
      new AppError('Validation failed', 400, { errors })
    );
  }

  try {
    const organizationId = req.header('x-organization-id');
    if (!organizationId || organizationId !== req.params.id) {
      return next(new AppError('Organization not found', 404));
    }
    const updated = await updateOrganizationService(req.params.id, payload, organizationId);

    if (!updated) {
      return next(new AppError('Organization not found', 404));
    }

    return res.status(200).json(updated);
  } catch (error) {
    return next(
      new AppError('Failed to update organization', 500, {
        cause: error,
      })
    );
  }
}

interface OrganizationDocParams {
  id: string;
  docType: string;
}

export async function listOrganizationDocumentsHandler(
  req: Request<OrganizationDocParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const organizationId = req.header('x-organization-id');
    if (!organizationId || organizationId !== req.params.id) {
      return next(new AppError('Organization not found', 404));
    }
    const rows = await listOrganizationDocumentsService(organizationId);
    return res.status(200).json(rows);
  } catch (error) {
    return next(
      new AppError('Failed to list organization documents', 500, { cause: error })
    );
  }
}

export async function getOrganizationDocumentHandler(
  req: Request<OrganizationDocParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const organizationId = req.header('x-organization-id');
    if (!organizationId || organizationId !== req.params.id) {
      return next(new AppError('Organization not found', 404));
    }
    const row = await getOrganizationDocumentService(organizationId, req.params.docType);
    if (!row) return next(new AppError('Document not found', 404));
    return res.status(200).json(row);
  } catch (error) {
    return next(
      new AppError('Failed to retrieve organization document', 500, { cause: error })
    );
  }
}

export async function upsertOrganizationDocumentHandler(
  req: Request<OrganizationDocParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const payload = {
      doc_type: req.params.docType,
      file_name: req.body?.file_name,
      mime_type: req.body?.mime_type,
      file_data: req.body?.file_data,
    };

    const organizationId = req.header('x-organization-id');
    if (!organizationId || organizationId !== req.params.id) {
      return next(new AppError('Organization not found', 404));
    }
    const row = await upsertOrganizationDocumentService(organizationId, payload);
    return res.status(200).json(row);
  } catch (error) {
    return next(
      new AppError('Failed to save organization document', 500, { cause: error })
    );
  }
}

export async function deleteOrganizationDocumentHandler(
  req: Request<OrganizationDocParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const organizationId = req.header('x-organization-id');
    if (!organizationId || organizationId !== req.params.id) {
      return next(new AppError('Organization not found', 404));
    }
    const deleted = await deleteOrganizationDocumentService(organizationId, req.params.docType);
    if (!deleted) return next(new AppError('Document not found', 404));
    return res.status(200).json({ message: 'Document deleted successfully' });
  } catch (error) {
    return next(
      new AppError('Failed to delete organization document', 500, { cause: error })
    );
  }
}
