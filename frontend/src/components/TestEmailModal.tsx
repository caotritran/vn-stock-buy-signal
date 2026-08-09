import { useState } from 'react'
import type { FormEvent } from 'react'
import Modal from './Modal'
import { sendTestEmail } from '../api/notifications'
import { ApiError } from '../api/client'

interface TestEmailModalProps {
  onClose: () => void
}

export default function TestEmailModal({ onClose }: TestEmailModalProps) {
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSending(true)
    setResult(null)
    try {
      const res = await sendTestEmail(email.trim())
      if (res.sent) {
        setResult({ ok: true, message: `Đã gửi email thử tới ${email.trim()}. Kiểm tra hộp thư.` })
      } else {
        setResult({ ok: false, message: res.error ?? 'Gửi email thất bại. Kiểm tra lại cấu hình SMTP.' })
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setResult({ ok: false, message: err.message })
      } else {
        setResult({ ok: false, message: 'Gửi email thất bại. Vui lòng thử lại.' })
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal title="Gửi email thử" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <p className="chart-caption">
          Gửi 1 email thử để kiểm tra cấu hình SMTP đã đúng chưa, không cần đợi có tín hiệu mua thật.
        </p>
        <label className="field">
          <span>Email nhận thử</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </label>

        {result && (
          <div className={result.ok ? 'form-hint' : 'form-error'}>{result.message}</div>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Đóng
          </button>
          <button type="submit" className="btn btn--primary" disabled={sending}>
            {sending ? 'Đang gửi…' : 'Gửi thử'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
