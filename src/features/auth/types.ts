export interface AuthFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

export interface RequestMetaContext {
  ipAddress: string | null;
  userAgent: string | null;
}
