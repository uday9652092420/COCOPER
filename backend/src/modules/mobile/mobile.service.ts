import { getMobileBootstrapRepo } from './mobile.repository.js';
import { getMobileAppPermissions } from '../auth/auth.repository.js';
import type { MobileBootstrapResponse } from './mobile.types.js';

export async function getMobileBootstrap(
  userId: string,
  requestId?: string,
): Promise<MobileBootstrapResponse | null> {
  const data = await getMobileBootstrapRepo(userId);

  if (!data) return null;

  const mobilePermissions = await getMobileAppPermissions(
    userId,
    data.organization.id,
    requestId ? { requestId, clientType: 'mobile' } : undefined,
  );

  return {
    success: true,
    ...data,
    user: {
      ...data.user,
      ...mobilePermissions,
    },
  };
}