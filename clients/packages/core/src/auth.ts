import { api } from './client';

// Numeric values of the API's C# enums.
export const ActorType = { CompanyEmployee: 1, PlatformAdmin: 2 } as const;
export const CompanyType = { Platform: 0, Developer: 1, Brokerage: 2 } as const;
export const CompanyStatus = {
  Pending: 1,
  UnderReview: 2,
  Approved: 3,
  Rejected: 4,
  Suspended: 5,
} as const;
export const LoginOutcome = { Success: 1 } as const;

export interface CurrentUser {
  userId: string;
  email: string;
  fullName: string;
  actorType: number;
  companyId: string | null;
  companyName: string | null;
  companyType: number;
  companyStatus: number | null;
  isCompanyOwner: boolean;
  isPlatformVip: boolean;
  platformRole: string | null;
  emailConfirmed: boolean;
  mfaEnabled: boolean;
  /** A platform admin who still has to turn on two-step sign-in. Nothing else opens until then. */
  mustSetUpMfa?: boolean;
}

export interface LoginOutcomeResponse {
  requiresMfa: boolean;
  mfaChallengeToken: string | null;
  /** Present for mobile clients only. The web gets HttpOnly cookies instead. */
  accessToken: string | null;
  refreshToken: string | null;
  user: CurrentUser | null;
}

export interface ActiveSession {
  deviceId: string;
  clientPlatform: string;
  deviceName: string;
  lastIpAddress: string | null;
  lastSeenAtUtc: string;
  isCurrentSession: boolean;
}

export interface LoginActivity {
  id: number;
  clientPlatform: string;
  ipAddress: string | null;
  outcome: number;
  occurredAtUtc: string;
}

export const auth = {
  login: (email: string, password: string, deviceName: string) =>
    api.post<LoginOutcomeResponse>('/auth/login', { email, password, deviceName }),
  completeMfa: (mfaChallengeToken: string, mfaCode: string, deviceName: string) =>
    api.post<LoginOutcomeResponse>('/auth/mfa/challenge', {
      mfaChallengeToken,
      mfaCode,
      deviceName,
    }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get<CurrentUser>('/auth/me'),
  verifyEmail: (token: string) => api.post('/auth/email/verify', { token }),
  resendVerification: () => api.post('/auth/email/resend'),
  forgotPassword: (email: string) => api.post<unknown>('/auth/password/forgot', { email }),
  resetPassword: (token: string, newPassword: string) =>
    api.post('/auth/password/reset', { token, newPassword }),
  beginMfaSetup: () =>
    api.post<{ manualEntryKey: string; provisioningUri: string }>('/auth/mfa/setup'),
  enableMfa: (code: string) => api.post('/auth/mfa/verify', { code }),
  disableMfa: (currentPassword: string, code: string) =>
    api.post('/auth/mfa/disable', { currentPassword, code }),
  sessions: () => api.get<ActiveSession[]>('/auth/sessions'),
  revokeSession: (deviceId: string) => api.delete(`/auth/sessions/${deviceId}`),
  loginActivity: () => api.get<LoginActivity[]>('/auth/login-activity'),
};

export type HomeArea = 'admin' | 'workspace' | 'application';

/** Where a signed-in user belongs: administration, the company workspace, or their application. */
export function homeAreaOf(user: CurrentUser): HomeArea {
  if (user.actorType === ActorType.PlatformAdmin) return 'admin';
  return user.companyStatus === CompanyStatus.Approved ? 'workspace' : 'application';
}

// Same rules as StrongPassword in the API's IdentityValidators.cs
export const isStrongPassword = (value: string) =>
  value.length >= 10 &&
  value.length <= 128 &&
  [/[A-Z]/, /[a-z]/, /[0-9]/, /[^a-zA-Z0-9]/].every((rule) => rule.test(value));
