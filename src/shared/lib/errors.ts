export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
  }
}

export class AuthError extends AppError {
  constructor(
    code: string = "UNAUTHENTICATED",
    status: 401 | 403 = 401,
    message: string = "Sesi tidak valid, silakan login kembali",
  ) {
    super(code, status, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    code: string = "FORBIDDEN",
    message: string = "Anda tidak memiliki akses untuk tindakan ini",
  ) {
    super(code, 403, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = "Data tidak ditemukan") {
    super("NOT_FOUND", 404, message);
  }
}

export class ValidationError extends AppError {
  constructor(message: string = "Data yang dikirim tidak valid") {
    super("VALIDATION_ERROR", 400, message);
  }
}
