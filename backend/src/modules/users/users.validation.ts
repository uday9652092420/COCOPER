import { AppError } from '../../utils/AppError.js';

export function normalizeUserMobileNo(value: string | null | undefined): string | null {
  const mobileNo = String(value ?? '').trim();
  if (!mobileNo) return null;
  if (!/^\d{10}$/.test(mobileNo)) {
    throw new AppError('Mobile number must be exactly 10 digits', 422);
  }
  return mobileNo;
}
