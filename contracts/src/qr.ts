export interface QrCredentialSummary { id: string; status: string; credentialRef: string }
export type SelfQrTokenState = "ACTIVE" | "USED" | "EXPIRED" | "REVOKED"
export interface SelfQrStatus { credential: QrCredentialSummary | null; signingAvailable: boolean; serverTime: string; tokenState: SelfQrTokenState | null }
export interface IssuedQrToken { token: string; tokenId: string; credentialId: string; issuedAt: string; expiresAt: string; serverTime: string; refreshAfterSeconds: number }
/** @deprecated Use IssuedQrToken: static QR is no longer accepted. */
export type StaticQrCode = IssuedQrToken
export interface QrClaims { iss: string; aud: string; sub: string; jti: string; iat: number; exp: number; kind: "DYNAMIC" }
export type QrValidationResult = { valid: true; employeeId: string; tokenId: string; credentialId: string; expiresAt: string | null } | { valid: false; reasonCode: string }
