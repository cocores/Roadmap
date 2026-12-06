import { Check, Copy, Mail, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isStale } from '../data/constants'
import { fetchChangesSince } from '../lib/api'

// Plain-text weekly summary, ready to paste into email or Teams.
function buildDigest({ initiatives, changes, since }) {
  const byId = Object.fromEntries(initiatives.map((i) => [i.id, i]))
  const today = new Date()
  const fmt = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const lines = [`Roadmap digest — ${fmt(since)} to ${fmt(today)}`, '']

  const changed = (field, to) =>
    changes.filter((c) => (c.changes ?? []).some((x) => x.field === field && (to === undefined || x.to === to)))
  const titles = (list) => [...new Set(list.map((c) => byId[c.initiativeId]?.title ?? c.title).filter(Boolean))]

  const section = (title, items) => {
    if (!items.length) return
    lines.push(`${title} (${items.length})`)
    for (const item of items) lines.push(`  • ${item}`)
    lines.push('')
  }

  section('Shipped', titles(changed('status', 'Live')))
  section('Went off track', titles(changed('health', 'Red')))
  section('Now at risk', titles(changed('health', 'Yellow')))
  section('Back on track', titles(changed('health', 'Green')))
  section('New initiatives', titles(changes.filter((c) => c.type === 'created')))
  section(
    'Moved',
    changed('startMonth').map((c) => byId[c.initiativeId]?.title ?? c.title).filter((v, i, a) => v && a.indexOf(v) === i)
  )

  const soon = new Date(today.getTime() + 14 * 86400000).toISOString().slice(0, 10)
  const now = today.toISOString().slice(0, 10)
  const milestones = initiatives
    .filter((i) => !i.archived)
    .flatMap((i) => (i.milestones ?? []).map((m) => ({ ...m, i })))
    .filter((m) => m.date >= now && m.date <= soon)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((m) => `${m.date} — ${m.name} (${m.i.title})`)
  section('Milestones in the next 2 weeks', milestones)

  section(
    'Needs attention',
    initiatives
      .filter((i) => !i.archived && (i.health === 'Red' || i.health === 'Yellow'))
      .map((i) => `${i.title} — ${i.health === 'Red' ? 'Off track' : 'At risk'}${i.statusNote ? `: ${i.statusNote}` : ''}`)
  )
  section('Waiting on an update', initiatives.filter((i) => isStale(i)).map((i) => `${i.title} (${i.pm})`))

  lines.push(`${changes.length} change${changes.length === 1 ? '' : 's'} recorded this week.`)
  return lines.join('\n')
}

export default function DigestDialog({ initiatives, onClose }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const since = new Date(Date.now() - 7 * 86400000)
    fetchChangesSince(since)
      .then((changes) => setText(buildDigest({ initiatives, changes, since })))
      .catch((err) => {
        setError(err.message)
        setText(buildDigest({ initiatives, changes: [], since }))
      })
    // Built once when opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy the digest:', text)
    }
  }

  const mailto = `mailto:?subject=${encodeURIComponent('Roadmap weekly digest')}&body=${encodeURIComponent(text)}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl light:border-slate-200 light:bg-white">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Mail size={17} /> Weekly digest
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-slate-400 hover:text-slate-100 light:hover:text-slate-700">
            <X size={18} />
          </button>
        </div>
        <p className="mb-2 text-xs text-slate-500">
          The last 7 days, from change history. Edit if you like, then copy it into email or Teams.
        </p>
        {error && (
          <p className="mb-2 text-xs text-amber-500">
            Couldn&apos;t read change history ({error}) — showing current status only.
          </p>
        )}
        <textarea
          value={text || 'Building digest…'}
          onChange={(e) => setText(e.target.value)}
          className="min-h-[18rem] flex-1 rounded-xl border border-slate-700 bg-slate-950/60 p-3 font-mono text-xs leading-relaxed text-slate-200 outline-none light:border-slate-300 light:bg-slate-50 light:text-slate-800"
        />
        <div className="mt-3 flex justify-end gap-2">
          <a href={mailto} className="flex items-center gap-1.5 rounded-full border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 light:border-slate-300 light:text-slate-600 light:hover:bg-slate-100">
            <Mail size={15} /> Open in email
          </a>
          <button type="button" onClick={copy} className="flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500">
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  )
}
