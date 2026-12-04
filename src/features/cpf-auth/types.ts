export type CpfCheckStatus = 
  | 'pre_registered_pending'
  | 'already_registered'
  | 'erp_first_access'
  | 'not_pre_registered';

export interface ActivateErpClientInput {
  cpf: string;
  dob: string;
  email: string;
  password: string;
  phone?: string;
}

export interface PreRegisteredClient {
  name: string;
  status: 'pending' | 'registered';
  claimedBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface UserAuthDoc {
  uid: string;
  name: string;
  cpf: string;
  email: string;
  emailReal?: string;
  createdAt: any;
  role?: string;
  phone?: string;
}

export interface CpfCheckResult {
  status: CpfCheckStatus;
  name?: string;
  maskedName?: string;
  erpUnavailable?: boolean;
  locked?: boolean;
  message?: string;
}

export interface CpfAuthSuccess<T> {
  success: true;
  data: T;
}

export interface CpfAuthFailure {
  success: false;
  error: string;
  code?: string;
}

export type CpfAuthResult<T> = CpfAuthSuccess<T> | CpfAuthFailure;

export type EmailMigrationStep = 'input' | 'reauth' | 'sent';

export interface EmailMigrationResult {
  success: boolean;
  requiresReauth?: boolean;
  message?: string;
}
