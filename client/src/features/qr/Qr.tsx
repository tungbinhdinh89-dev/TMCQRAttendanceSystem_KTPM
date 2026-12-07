import PasswordField from "../../components/PasswordField"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { Navigate } from "react-router-dom"
import { Alert, Button, CircularProgress, TextField } from "@mui/material"
import QRCode from "react-qr-code"
import { Card, PageHeader } from "../../components/ui"
import { managementSession, ManagementError, type ManagementIdentity } from "../../data/management"
import { qrApi, QrError } from "../../data/qr"
import MandatoryPasswordChange from "../auth/MandatoryPasswordChange"
import { AccessMessage } from "../auth/ServerAccess"
import "./qr.css"

type DisplayQr = Awaited<ReturnType<typeof qrApi.code>>
const roleNames: Record<string, string> = { EMP: "Nhân viên", HR: "Nhân sự", SUP: "Giám sát tổ", SEC: "Bảo vệ", ADM: "Quản trị hệ thống", EXE: "Điều hành" }
export default function Qr() {
  const [identity, setIdentity] = useState<ManagementIdentity | null>(null)
  const [qr, setQr] = useState<DisplayQr | null>(null)
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [remaining, setRemaining] = useState(0)
  const generation = useRef(0)
  const pending = useRef(false)
  const currentQr = useRef<DisplayQr | null>(null)
  const deadline = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const clearQr = useCallback(() => { currentQr.current = null; deadline.current = 0; setQr(null); setRemaining(0) }, [])
  const invalidate = useCallback(() => { generation.current++; controller.current?.abort(); pending.current = false; clearQr() }, [clearQr])
  const displayedUser = useRef<string | null>(null)
  const employee = identity?.roles.some(r => r.code === "EMP") ?? false
  const check = useCallback(async () => {
    if (pending.current || document.hidden || !navigator.onLine) return
    pending.current = true
    const epoch = generation.current
    const request = new AbortController()
    controller.current = request
    const timeout = window.setTimeout(() => request.abort(), 10000)
    try {
      const user = await managementSession.me(request.signal)
      if (epoch !== generation.current) return
      if (displayedUser.current !== user.userId) clearQr()
      displayedUser.current = user.userId
      setIdentity(user)
      if (user.mustChangePassword || !user.roles.some(r => r.code === "EMP")) { clearQr(); return }
      const held = currentQr.current
      const status = await qrApi.status(held?.tokenId, request.signal)
      if (epoch !== generation.current) return
      if (status.credential?.status !== "ACTIVE") { clearQr(); setError(""); return }
      if (!status.signingAvailable) throw new Error("Máy chủ chưa sẵn sàng cấp mã bảo mật. Vui lòng thử lại sau.")
      if (held && status.tokenState === "ACTIVE" && Date.parse(held.expiresAt) > Date.parse(status.serverTime) && deadline.current > performance.now()) { setError(""); return }
      clearQr()
      const started = performance.now()
      const code = await qrApi.code(request.signal)
      const after = await managementSession.me(request.signal)
      if (epoch !== generation.current) return
      if (after.userId !== user.userId || after.mustChangePassword) { clearQr(); setIdentity(after); return }
      // Subtract the entire round trip conservatively; local wall-clock changes cannot extend TTL.
      deadline.current = started + Date.parse(code.expiresAt) - Date.parse(code.serverTime)
      if (deadline.current <= performance.now()) throw new Error("Mã đã hết hạn khi nhận. Vui lòng kiểm tra lại kết nối.")
      currentQr.current = code; setQr(code); setRemaining(Math.ceil((deadline.current - performance.now()) / 1000)); setError("")
    } catch (e) {
      if (epoch !== generation.current) return
      clearQr()
      if ((e instanceof QrError || e instanceof ManagementError) && e.status === 401) { setIdentity(null); setError("") }
      else setError(e instanceof Error ? e.message : "Không thể kiểm tra mã QR. Vui lòng thử lại.")
    } finally { clearTimeout(timeout); if (epoch === generation.current) { pending.current = false; setChecking(false) } }
  }, [clearQr])
  useEffect(() => {
    void check()
    // Four seconds leaves margin for detecting redemption within the five-second polling target.
    const timer = window.setInterval(() => { if (!document.hidden) void check() }, 4000)
    const countdown = window.setInterval(() => {
      if (!currentQr.current) return
      const seconds = Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000))
      setRemaining(seconds)
      if (!seconds) { clearQr(); void check() }
    }, 200)
    const visibility = () => { invalidate(); if (!document.hidden) void check() }
    const offline = () => { invalidate(); setError("Mất kết nối. Mã đã được ẩn; kết nối lại để nhận QR mới từ máy chủ.") }
    const resume = () => { invalidate(); void check() }
    document.addEventListener("visibilitychange", visibility); window.addEventListener("offline", offline); window.addEventListener("online", resume); window.addEventListener("focus", resume)
    return () => { invalidate(); clearInterval(timer); clearInterval(countdown); document.removeEventListener("visibilitychange", visibility); window.removeEventListener("offline", offline); window.removeEventListener("online", resume); window.removeEventListener("focus", resume) }
  }, [check, clearQr, invalidate])
  async function login(event: FormEvent) {
    event.preventDefault(); invalidate(); setBusy(true); setError(""); setNotice("")
    try { setIdentity(await managementSession.login(username.trim(), password)); await check() }
    catch (e) { setError(e instanceof Error ? e.message : "Không thể đăng nhập.") }
    finally { setPassword(""); setBusy(false) }
  }
  async function logout() {
    invalidate(); setBusy(true); setError("")
    try { await managementSession.logout(); setIdentity(null) }
    catch (e) { setError(e instanceof Error ? e.message : "Chưa đăng xuất được. Vui lòng thử lại.") }
    finally { setBusy(false) }
  }
  if (!checking && !identity) return <Navigate to="/login" replace />
  if (identity && !identity.mustChangePassword && !employee) return <AccessMessage identity={identity} />
  return <main className="self-qr-page">
    <PageHeader title="Mã QR của tôi" description="Mã cá nhân có hạn 60 giây, dùng một lần để chấm công." />
    {error && <Alert severity="error" role="alert">{error}</Alert>}
    {notice && <Alert severity="success" role="status">{notice}</Alert>}
    {checking ? <CircularProgress aria-label="Kiểm tra phiên đăng nhập" /> : !identity ? <Card><h2>Đăng nhập nhân viên</h2><form onSubmit={login} className="self-qr-form"><TextField label="Tên đăng nhập" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} required disabled={busy} /><PasswordField label="Mật khẩu" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required disabled={busy} /><Button type="submit" variant="contained" disabled={busy}>Đăng nhập</Button></form></Card> : identity.mustChangePassword ? <MandatoryPasswordChange onChanged={() => { invalidate(); setIdentity(null); setNotice("Đã đổi mật khẩu. Đăng nhập lại bằng mật khẩu mới.") }} onLogout={logout} /> : <>
      <Card className="self-qr-profile"><section aria-labelledby="qr-profile-title">
        <p className="self-qr-profile-label">Thông tin nhân viên</p>
        <h2 id="qr-profile-title">{identity.employee?.fullName || "Chưa cập nhật họ tên"}</h2>
        <dl>
          <div><dt>Mã nhân viên</dt><dd>{identity.employee?.employeeCode || "Chưa cập nhật"}</dd></div>
          <div><dt>Vai trò hệ thống</dt><dd>{[...new Set(identity.roles.map(r => roleNames[r.code] || r.code))].join(", ") || "Chưa được cấp"}</dd></div>
          <div><dt>Tài khoản</dt><dd>{identity.username}</dd></div>
          {identity.employee && <div><dt>Trạng thái hồ sơ</dt><dd>{identity.employee.status === "ACTIVE" ? "Đang làm việc" : "Ngừng hoạt động"}</dd></div>}
        </dl>
      </section></Card>
      {!employee ? <Alert severity="warning">Chỉ tài khoản có quyền nhân viên được xem QR cá nhân.</Alert> : <Card className="self-qr-card">
        {qr && remaining > 0 ? <><div className="self-qr-code"><QRCode value={qr.token} size={360} bgColor="#ffffff" fgColor="#000000" title="Mã QR chấm công dùng một lần" /></div><div className="self-qr-countdown"><strong>Còn {remaining} giây</strong><progress aria-label="Thời gian còn hiệu lực của QR" max={60} value={remaining} /><p>Mã sẽ tự đổi khi hết hạn hoặc đã được sử dụng.</p></div></> : <div className="self-qr-placeholder"><p>Chưa có QR hợp lệ để hiển thị.</p><p>{error ? "Kiểm tra kết nối và thử lại. Nếu quyền QR bị thu hồi, liên hệ nhân sự." : "Đang kiểm tra quyền QR. Nếu chưa được cấp quyền, hãy liên hệ nhân sự."}</p></div>}
        <Button onClick={() => { setError(""); void check() }} disabled={busy || !navigator.onLine}>Kiểm tra trạng thái QR</Button>
        <p className="self-qr-help">HR cấp quyền sử dụng QR; máy chủ tự cấp mã mới, không cần HR cấp lại mỗi phút. Mỗi mã chỉ ghi công thành công một lần. Không chia sẻ mã: QR ngắn hạn vẫn có thể bị lợi dụng nếu chia sẻ ngay khi còn hiệu lực. Scanner phải xác minh trực tuyến.</p>
      </Card>}
    </>}
  </main>
}
