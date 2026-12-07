import { ArrowRight, ClipboardList, QrCode, ScanLine } from "lucide-react"
import { Link } from "react-router-dom"
import { Brand } from "../../components/ui"
import { ThemeToggle } from "../../components/layout"
import "./landing.css"

const steps = [
  { icon: QrCode, title: "Mở QR cá nhân", description: "Nhân viên đăng nhập để nhận mã chấm công." },
  { icon: ScanLine, title: "Quét tại cổng", description: "Bảo vệ chọn trạm vào hoặc ra và quét mã." },
  { icon: ClipboardList, title: "Xem lại lịch sử", description: "Tra cứu lượt chấm công trong phạm vi của bạn." },
]

export default function Landing() {
  return (
    <div className="tmc-home">
      <a className="tmc-home-skip" href="#home-content">Đến nội dung chính</a>
      <header className="tmc-home-header">
        <Link className="tmc-home-brand" to="/" aria-label="TMC Access — Trang chủ"><Brand /></Link>
        <nav className="tmc-home-nav" aria-label="Điều hướng trang chủ">
          <ThemeToggle />
          <Link className="tmc-home-header-login" to="/login">Đăng nhập <ArrowRight size={16} aria-hidden="true" /></Link>
        </nav>
      </header>
      <main id="home-content" className="tmc-home-main" tabIndex={-1}>
        <section className="tmc-home-hero" aria-labelledby="home-title">
          <div className="tmc-home-copy">
            <p className="tmc-home-eyebrow"><span aria-hidden="true" />TMC ACCESS</p>
            <h1 id="home-title">Chấm công gọn hơn.<br /><span>Mỗi ngày dễ hơn.</span></h1>
            <p className="tmc-home-description">Mở mã QR, ghi nhận vào ra và xem lại lịch sử. Mọi việc trong một không gian làm việc.</p>
            <div className="tmc-home-actions">
              <Link className="tmc-home-button tmc-home-button-primary" to="/login">Đăng nhập <ArrowRight size={18} aria-hidden="true" /></Link>
              <Link className="tmc-home-button tmc-home-button-secondary" to="/scanner"><ScanLine size={18} aria-hidden="true" />Mở máy quét</Link>
            </div>
            <p className="tmc-home-help">Máy quét dành cho tài khoản bảo vệ được cấp quyền.</p>
          </div>
          <aside className="tmc-home-workflow" aria-labelledby="home-workflow-title">
            <p className="tmc-home-section-label">BẮT ĐẦU THẬT ĐƠN GIẢN</p>
            <h2 id="home-workflow-title">Từ mã QR đến lịch sử công.</h2>
            <ol className="tmc-home-steps">
              {steps.map(({ icon: Icon, title, description }, index) => (
                <li key={title}>
                  <span className="tmc-home-step-icon" aria-hidden="true"><Icon size={23} strokeWidth={1.7} /></span>
                  <div><span className="tmc-home-step-number">Bước {index + 1}</span><h3>{title}</h3><p>{description}</p></div>
                </li>
              ))}
            </ol>
          </aside>
        </section>
      </main>
      <footer className="tmc-home-footer"><span>TMC Access</span><p>Không gian làm việc dành cho tài khoản được cấp.</p></footer>
    </div>
  )
}
