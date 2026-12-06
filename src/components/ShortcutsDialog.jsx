import { X } from 'lucide-react'

const SHORTCUTS = [
  ['n', 'New initiative', true],
  ['/', 'Search'],
  ['b', 'Board'],
  ['s', 'Stakeholder'],
  ['p', 'Planning'],
  ['c', 'Compare'],
  ['[  ]', 'Previous / next year'],
  ['?', 'Show this list'],
  ['Esc', 'Close a dialog'],
]

export default function ShortcutsDialog({ canEdit, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl light:border-slate-200 light:bg-white" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Keyboard shortcuts</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-slate-400 hover:text-slate-100 light:hover:text-slate-700">
            <X size={18} />
          </button>
        </div>
        <ul className="space-y-2 text-sm">
          {SHORTCUTS.filter(([, , editorOnly]) => canEdit || !editorOnly).map(([key, label]) => (
            <li key={key} className="flex items-center justify-between">
              <span className="text-slate-300 light:text-slate-700">{label}</span>
              <kbd className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-xs light:border-slate-300 light:bg-slate-100">{key}</kbd>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">Arrow keys move between slides in Slides mode.</p>
      </div>
    </div>
  )
}
