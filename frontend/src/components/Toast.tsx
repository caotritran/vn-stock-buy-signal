import './RunNowBanner.css'

interface ToastProps {
  message: string
  onDismiss: () => void
}

export default function Toast({ message, onDismiss }: ToastProps) {
  return (
    <div className="toast" role="alert">
      <button className="toast__close" onClick={onDismiss} aria-label="Dismiss">
        ×
      </button>
      {message}
    </div>
  )
}
