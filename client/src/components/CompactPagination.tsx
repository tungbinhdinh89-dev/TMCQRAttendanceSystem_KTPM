import { useId } from "react"
import { Pagination } from "@mui/material"
import "./compact-pagination.css"

type Props = {
  total: number
  page: number
  pageSize: number
  busy?: boolean
  label?: string
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}

export default function CompactPagination({ total, page, pageSize, busy = false, label = "Phân trang", onPageChange, onPageSizeChange }: Props) {
  const sizeId = useId()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, page), pages)
  const start = total ? (current - 1) * pageSize + 1 : 0
  const end = Math.min(current * pageSize, total)
  return <footer className="compact-pagination" aria-label={label} aria-busy={busy}>
    <span className="compact-pagination-range" role="status" aria-live="polite">
      {busy ? "Đang tải kết quả…" : <><strong>{start.toLocaleString("vi-VN")}–{end.toLocaleString("vi-VN")}</strong> / {total.toLocaleString("vi-VN")} kết quả</>}
    </span>
    <div className="compact-pagination-controls">
      <label className="compact-pagination-size" htmlFor={sizeId}>Số hàng
        <select id={sizeId} value={pageSize} disabled={busy} onChange={event => onPageSizeChange(Number(event.target.value))}>
          {[10, 15, 20, 25, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
      <Pagination count={pages} page={current} size="small" shape="rounded" color="primary" siblingCount={0} boundaryCount={1}
        disabled={busy || total === 0} onChange={(_, next) => onPageChange(next)}
        aria-label={`${label}: chọn trang`}
        getItemAriaLabel={(type, value, selected) => type === "page" ? `${selected ? "Trang hiện tại" : "Đến trang"} ${value}` : type === "previous" ? "Trang trước" : type === "next" ? "Trang tiếp theo" : type === "first" ? "Trang đầu" : "Trang cuối"} />
    </div>
  </footer>
}
