import { X } from 'lucide-react'
import { useEffect } from 'react'

// Bottom-of-screen confirmation with an optional Undo, gone after 8 seconds.
export default function UndoToast({ toast, onDismiss }) {
  // One timer per toast (the parent re-keys the toast for each new message).
  useEffect(() => {
    const t = setTimeout(onDismiss, 8000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="fixed inset-x-0 bottom-4 z-[70] flex justify-center px-4 print:hidden" role="status">
      <div className="flex max-w-lg items-center gap-3 rounded-full border border-slate-700 bg-slate-900 py-2 pl-4 pr-2 text-sm text-slate-100 shadow-2xl light:border-slate-200 light:bg-white light:text-slate-800">
        <span className="min-w-0 truncate">{toast.message}</span>
        {toast.undo && (
          <button type="button" onClick={toast.undo} className="shrink-0 rounded-full px-3 py-1 font-semibold text-brand-400 hover:bg-brand-500/10 light:text-brand-700">
            Undo
          </button>
        )}
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 rounded-full p-1 text-slate-400 hover:text-slate-100 light:hover:text-slate-700">
          <X size={15} />
        </button>
      </div>
    </div>
  )
}
