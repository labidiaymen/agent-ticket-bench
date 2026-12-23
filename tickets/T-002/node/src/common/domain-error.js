import { ErrorCode } from './error-codes.js';

/**
 * The single error type for business rule violations. Every instance carries a code from
 * ErrorCode; the message is for humans and logs only.
 */
export class DomainError extends Error {
  /**
   * @param {string} code one of ErrorCode
   * @param {string} message
   */
  constructor(code, message) {
    if (!Object.values(ErrorCode).includes(code)) {
      throw new TypeError(`unknown error code ${code}`);
    }
    super(`${code}: ${message}`);
    this.name = 'DomainError';
    this.code = code;
  }
}
