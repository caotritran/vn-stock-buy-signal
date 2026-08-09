import { useEffect, useRef, useState } from 'react'

interface InfoTooltipProps {
  text: string
}

// Small "ⓘ" button next to a field label. Click toggles a popover
// explaining what the field does — used on the advanced threshold fields,
// which are not self-explanatory to someone unfamiliar with the 3-layer
// signal algorithm (RS window, drawdown lookback, RSI threshold, etc).
//
// The popover is positioned with `position: fixed` and its coordinates
// computed from the trigger button's bounding rect, rather than relying on
// a `position: absolute` ancestor. This avoids it being clipped by
// scrollable containers with `overflow: auto/hidden` (e.g. the edit modal),
// which a simple absolutely-positioned popover would be.
export default function InfoTooltip({ text }: InfoTooltipProps) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false)
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    function reposition() {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      setCoords({ top: rect.bottom + 6, left: rect.left })
    }

    reposition()
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    window.addEventListener('scroll', reposition, true)
    window.addEventListener('resize', reposition)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
      window.removeEventListener('scroll', reposition, true)
      window.removeEventListener('resize', reposition)
    }
  }, [open])

  return (
    <span className="info-tooltip">
      <button
        ref={triggerRef}
        type="button"
        className="info-tooltip__trigger"
        aria-label="More information"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault()
          setOpen((v) => !v)
        }}
      >
        ⓘ
      </button>
      {open && (
        <div
          ref={popoverRef}
          className="info-tooltip__popover"
          style={{ top: coords.top, left: coords.left }}
        >
          {text}
        </div>
      )}
    </span>
  )
}
