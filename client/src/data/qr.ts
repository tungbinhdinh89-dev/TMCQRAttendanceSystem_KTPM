import { apiBase } from "../lib/api-base"
import { z } from "zod"
const base = apiBase
const credential = z.object({ id: z.string(), status: z.string(), credentialRef: z.string() })
const statusSchema = z.object({ credential: credential.nullable(), signingAvailable: z.boolean(), serverTime: z.string().datetime(), tokenState: z.enum(["ACTIVE", "USED", "EXPIRED", "REVOKED"]).nullable() })
const tokenSchema = z.object({ token: z.string().min(1), tokenId: z.string().uuid(), credentialId: z.string(), issuedAt: z.string().datetime(), expiresAt: z.string().datetime(), serverTime: z.string().datetime(), refreshAfterSeconds: z.number().positive() })
export type SelfQrStatus = z.infer<typeof statusSchema>
export class QrError extends Error { constructor(public status: number, message: string) { super(message) } }
async function request(path: string, method = "GET", signal?: AbortSignal) {
  const response = await fetch(`${base}${path}`, { method, credentials: "include", cache: "no-store", signal, ...(method === "POST" ? { headers: { "Content-Type": "application/json" }, body: "{}" } : {}) })
  if (!response.ok) {
    const messages: Record<number, string> = { 401: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", 403: "Tài khoản không được cấp QR hoặc quyền đã bị thu hồi.", 404: "Chưa có credential. Vui lòng liên hệ nhân sự.", 409: "Credential chưa sẵn sàng. Vui lòng kiểm tra lại với nhân sự.", 429: "Bạn cấp mã quá nhanh. Vui lòng đợi vài giây.", 503: "Máy chủ chưa sẵn sàng cấp mã bảo mật. Vui lòng thử lại sau." }
    throw new QrError(response.status, messages[response.status] || "Không thể kết nối để cấp mã. QR cũ đã được ẩn, không được gia hạn trên trình duyệt.")
  }
  return response.json()
}
export const qrApi = {
  async status(tokenId?: string, signal?: AbortSignal) { return statusSchema.parse(await request(`/qr/self${tokenId ? `?tokenId=${encodeURIComponent(tokenId)}` : ""}`, "GET", signal)) },
  async code(signal?: AbortSignal) { return tokenSchema.parse(await request("/qr/self/token", "POST", signal)) },
}
