import { Check, Clock, Gauge, Goal, Lightbulb, ListOrdered, ScrollText, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  CAPACITY,
  COLOR_CLASSES,
  DEFAULT_CAPACITY,
  GOALS,
  JOURNEYS,
  PMS,
  STALE_DAYS,
  daysSince,
  initiativeEndMonth,
  isStale,
  lastUpdatedAt,
  pmColor,
  riceScore,
  sortByPriority,
} from '../data/constants'
import { HEALTH_DOT } from '../data/stakeholder'
import { addDecision, addIdea, deleteDecision, subscribeDecisions, subscribeIdeas, updateIdea } from '../lib/api'

const TABS = [
  { key: 'stale', label: 'Needs update', icon: Clock },
  { key: 'rice', label: 'Prioritize', icon: ListOrdered },
  { key: 'capacity', label: 'Capacity', icon: Gauge },
  { key: 'goals', label: 'Goals', icon: Goal },
  { key: 'ideas', label: 'Ideas', icon: Lightbulb },
  { key: 'decisions', label: 'Decisions', icon: ScrollText },
]

const card = 'rounded-2xl border border-slate-800 bg-slate-900/60 p-4 light:border-slate-200 light:bg-white'
const input =
  'w-full rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-sm text-slate-100 outline-none focus:border-brand-500 light:border-slate-300 light:bg-white light:text-slate-800'
const primary = 'rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50'

function permissionHint(err) {
  return err && /permission/i.test(err) ? ' — publish the updated Firestore rules (firestore.rules).' : ''
}

function Dot({ health }) {
  return <span className={`h-2 w-2 shrink-0 rounded-full ${HEALTH_DOT[health] ?? 'bg-slate-500'}`} />
}

// ─── Needs update ──────────────────────────────────────────────────────────
function StalePanel({ initiatives, onOpen }) {
  const [now] = useState(() => Date.now())
  const stale = initiatives.filter((i) => isStale(i, now))
  const noNote = initiatives.filter((i) => !i.archived && i.status !== 'Live' && !i.statusNote && !isStale(i, now))
  const byPm = PMS.map((p) => ({ pm: p.name, items: stale.filter((i) => i.pm === p.name) })).filter((g) => g.items.length)
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400 light:text-slate-500">
        Initiatives that aren&apos;t Live and haven&apos;t had a status update in {STALE_DAYS}+ days. Adding a &quot;Latest
        update&quot; in the editor clears the flag.
      </p>
      {byPm.length === 0 && <div className={card}>Everything has a recent update. 🎉</div>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        {byPm.map((g) => (
          <section key={g.pm} className={card}>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <span className={`h-2.5 w-2.5 rounded-full ${COLOR_CLASSES[pmColor(g.pm)].solid}`} /> {g.pm}
              <span className="font-normal text-slate-500">{g.items.length}</span>
            </h3>
            <ul className="space-y-1.5">
              {g.items
                .sort((a, b) => lastUpdatedAt(a) - lastUpdatedAt(b))
                .map((i) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-2 text-left text-sm hover:text-brand-400">
                      <Dot health={i.health} />
                      <span className="min-w-0 flex-1 truncate">{i.title}</span>
                      <span className="shrink-0 text-xs text-amber-500">{daysSince(lastUpdatedAt(i), now)}d ago</span>
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      {noNote.length > 0 && (
        <section className={card}>
          <h3 className="mb-2 text-sm font-semibold">
            No status update written yet <span className="font-normal text-slate-500">{noNote.length}</span>
          </h3>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5 sm:grid-cols-2">
            {noNote.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-2 text-left text-sm hover:text-brand-400">
                  <Dot health={i.health} />
                  <span className="min-w-0 flex-1 truncate">{i.title}</span>
                  <span className="shrink-0 text-xs text-slate-500">{i.pm}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

// ─── RICE ──────────────────────────────────────────────────────────────────
function RicePanel({ initiatives, canEdit, onOpen, onApplyPriorities }) {
  const scored = initiatives.map((i) => ({ i, score: riceScore(i) }))
  const ranked = scored.filter((x) => x.score != null).sort((a, b) => b.score - a.score)
  const unscored = scored.filter((x) => x.score == null).map((x) => x.i)
  const [done, setDone] = useState(false)

  function apply() {
    // Renumber each quarter by RICE score; unscored items keep their order after.
    const patches = {}
    for (const q of [0, 1, 2, 3]) {
      const inQ = initiatives.filter((i) => Math.floor(i.startMonth / 3) === q)
      const ordered = [
        ...inQ.filter((i) => riceScore(i) != null).sort((a, b) => riceScore(b) - riceScore(a)),
        ...sortByPriority(inQ.filter((i) => riceScore(i) == null)),
      ]
      ordered.forEach((i, idx) => {
        if (i.priority !== idx + 1) patches[i.id] = { priority: idx + 1 }
      })
    }
    onApplyPriorities(patches)
    setDone(true)
    setTimeout(() => setDone(false), 2500)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-400 light:text-slate-500">
          RICE = Reach × Impact × Confidence ÷ Effort. Fill these in under &quot;Prioritization (RICE)&quot; in each
          initiative&apos;s editor.
        </p>
        {canEdit && ranked.length > 0 && (
          <button type="button" onClick={apply} className={primary}>
            {done ? 'Priorities updated' : 'Set quarter priorities from RICE'}
          </button>
        )}
      </div>
      <div className={`${card} overflow-x-auto p-0`}>
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr className="border-b border-slate-800 light:border-slate-200">
              <th className="px-4 py-2.5 font-medium">#</th>
              <th className="px-2 py-2.5 font-medium">Initiative</th>
              <th className="px-2 py-2.5 text-right font-medium">Reach</th>
              <th className="px-2 py-2.5 text-right font-medium">Impact</th>
              <th className="px-2 py-2.5 text-right font-medium">Conf.</th>
              <th className="px-2 py-2.5 text-right font-medium">Effort</th>
              <th className="px-4 py-2.5 text-right font-medium">Score</th>
            </tr>
          </thead>
          <tbody>
            {ranked.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                  No initiatives scored yet.
                </td>
              </tr>
            )}
            {ranked.map(({ i, score }, idx) => (
              <tr key={i.id} onClick={() => onOpen(i)} className="cursor-pointer border-b border-slate-800/60 hover:bg-slate-800/40 light:border-slate-100 light:hover:bg-slate-50">
                <td className="px-4 py-2 tabular-nums text-slate-500">{idx + 1}</td>
                <td className="px-2 py-2">
                  <div className="flex items-center gap-2">
                    <Dot health={i.health} />
                    <span className="font-medium">{i.title}</span>
                  </div>
                  <div className="pl-4 text-xs text-slate-500">
                    Q{Math.floor(i.startMonth / 3) + 1} · {i.journey} · {i.pm}
                  </div>
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{i.reach.toLocaleString()}</td>
                <td className="px-2 py-2 text-right tabular-nums">{i.impactScore}</td>
                <td className="px-2 py-2 text-right tabular-nums">{i.confidence}%</td>
                <td className="px-2 py-2 text-right tabular-nums">{i.effort} pm</td>
                <td className="px-4 py-2 text-right font-semibold tabular-nums">{score.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {unscored.length > 0 && (
        <section className={card}>
          <h3 className="mb-2 text-sm font-semibold">
            Not scored yet <span className="font-normal text-slate-500">{unscored.length}</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            {unscored.map((i) => (
              <button key={i.id} type="button" onClick={() => onOpen(i)} className="rounded-full border border-slate-700 px-3 py-1 text-xs hover:border-brand-500 light:border-slate-300">
                {i.title}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

// ─── Capacity ──────────────────────────────────────────────────────────────
// Each initiative's effort is spread evenly across the months it spans.
function quarterLoads(initiatives) {
  const loads = {}
  for (const i of initiatives) {
    if (!(typeof i.effort === 'number' && i.effort > 0)) continue
    const start = i.startMonth
    const end = initiativeEndMonth(i)
    const perMonth = i.effort / (end - start + 1)
    for (let m = start; m <= end; m++) {
      const key = `${i.pm}|${Math.floor(m / 3)}`
      loads[key] = (loads[key] ?? 0) + perMonth
    }
  }
  return loads
}

function CapacityPanel({ initiatives }) {
  const loads = quarterLoads(initiatives)
  const missing = initiatives.filter((i) => !(typeof i.effort === 'number' && i.effort > 0))
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400 light:text-slate-500">
        Planned effort (person-months, from RICE effort) against each PM&apos;s quarterly capacity (set on the Admin page).
      </p>
      <div className={`${card} overflow-x-auto p-0`}>
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr className="border-b border-slate-800 light:border-slate-200">
              <th className="px-4 py-2.5 font-medium">PM</th>
              {['Q1', 'Q2', 'Q3', 'Q4'].map((q) => (
                <th key={q} className="px-2 py-2.5 font-medium">
                  {q}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PMS.map((p) => {
              const cap = Number(CAPACITY[p.name] ?? DEFAULT_CAPACITY)
              return (
                <tr key={p.name} className="border-b border-slate-800/60 light:border-slate-100">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 font-medium">
                      <span className={`h-2.5 w-2.5 rounded-full ${COLOR_CLASSES[p.color]?.solid ?? 'bg-slate-500'}`} />
                      {p.name}
                    </div>
                    <div className="pl-4 text-xs text-slate-500">{cap} pm / quarter</div>
                  </td>
                  {[0, 1, 2, 3].map((q) => {
                    const load = loads[`${p.name}|${q}`] ?? 0
                    const ratio = cap ? load / cap : load ? Infinity : 0
                    const over = ratio > 1
                    const tight = ratio > 0.85 && !over
                    return (
                      <td key={q} className="px-2 py-3 align-top" title={`${load.toFixed(1)} of ${cap} person-months`}>
                        <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-semibold tabular-nums">{load.toFixed(1)}</span>
                          <span className={over ? 'font-medium text-red-400' : tight ? 'text-amber-500' : 'text-slate-500'}>
                            {over ? 'Over' : tight ? 'Tight' : `${Math.round(ratio * 100)}%`}
                          </span>
                        </div>
                        <div className="h-2 rounded-r bg-slate-800 light:bg-slate-100">
                          <div
                            className={`h-full rounded-r ${over ? 'bg-red-500' : tight ? 'bg-amber-400' : 'bg-brand-600'}`}
                            style={{ width: `${Math.min(100, ratio * 100)}%` }}
                          />
                        </div>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {missing.length > 0 && (
        <p className="text-xs text-slate-500">
          {missing.length} initiative{missing.length > 1 ? 's have' : ' has'} no effort estimate and {missing.length > 1 ? 'are' : 'is'} not counted.
        </p>
      )}
    </div>
  )
}

// ─── Goals ─────────────────────────────────────────────────────────────────
function GoalsPanel({ initiatives, onOpen }) {
  const unlinked = initiatives.filter((i) => !(i.goals ?? []).some((g) => GOALS.some((x) => x.id === g)))
  if (GOALS.length === 0) {
    return <div className={card}>No company goals yet. Editors can add them on the Admin page, then link initiatives in the editor.</div>
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        {GOALS.map((g) => {
          const items = sortByPriority(initiatives.filter((i) => (i.goals ?? []).includes(g.id)))
          const counts = { Green: 0, Yellow: 0, Red: 0 }
          for (const i of items) if (counts[i.health] != null) counts[i.health]++
          return (
            <section key={g.id} className={card}>
              <h3 className="text-base font-semibold">{g.name}</h3>
              <p className="mb-2 text-xs text-slate-500">
                {items.length} initiative{items.length === 1 ? '' : 's'} · {counts.Green} on track · {counts.Yellow} at risk · {counts.Red} off track
              </p>
              {items.length === 0 ? (
                <p className="text-sm text-amber-500">Nothing supports this goal yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {items.map((i) => (
                    <li key={i.id}>
                      <button type="button" onClick={() => onOpen(i)} className="flex w-full items-center gap-2 text-left text-sm hover:text-brand-400">
                        <Dot health={i.health} />
                        <span className="min-w-0 flex-1 truncate">{i.title}</span>
                        <span className="shrink-0 text-xs text-slate-500">{i.status}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
      {unlinked.length > 0 && (
        <section className={card}>
          <h3 className="mb-2 text-sm font-semibold">
            Not linked to a goal <span className="font-normal text-slate-500">{unlinked.length}</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            {unlinked.map((i) => (
              <button key={i.id} type="button" onClick={() => onOpen(i)} className="rounded-full border border-slate-700 px-3 py-1 text-xs hover:border-brand-500 light:border-slate-300">
                {i.title}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

// ─── Ideas ─────────────────────────────────────────────────────────────────
function IdeasPanel({ canEdit, user, onAccept }) {
  const [ideas, setIdeas] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ title: '', description: '', journey: JOURNEYS[0]?.name ?? '' })
  const [filter, setFilter] = useState('New')
  const [declining, setDeclining] = useState(null)
  const [reason, setReason] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => subscribeIdeas(setIdeas, (err) => setError(err.message)), [])

  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    try {
      await addIdea({ title: form.title.trim(), description: form.description.trim(), journey: form.journey }, user)
      setForm((f) => ({ ...f, title: '', description: '' }))
      setSent(true)
      setTimeout(() => setSent(false), 2500)
    } catch (err) {
      setError(err.message)
    }
  }

  const shown = (ideas ?? []).filter((i) => filter === 'All' || i.status === filter)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <form onSubmit={submit} className={`${card} space-y-3 self-start`}>
        <h3 className="text-sm font-semibold">Submit an idea</h3>
        <p className="text-xs text-slate-500">Anyone can suggest something for the roadmap. PMs review new ideas here.</p>
        <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="What should we build?" className={input} aria-label="Idea title" />
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Why does it matter? Who is it for?"
          className={input}
          aria-label="Idea description"
        />
        <select value={form.journey} onChange={(e) => setForm({ ...form, journey: e.target.value })} className={input} aria-label="Journey">
          {JOURNEYS.map((j) => (
            <option key={j.name}>{j.name}</option>
          ))}
        </select>
        <button type="submit" className={primary}>
          {sent ? 'Submitted — thank you!' : 'Submit idea'}
        </button>
      </form>

      <section className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Backlog</h3>
          <div className="flex gap-1 text-xs">
            {['New', 'Accepted', 'Declined', 'All'].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-full px-2.5 py-1 ${filter === f ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-slate-100 light:hover:text-slate-800'}`}
              >
                {f}
                {f !== 'All' && ` ${(ideas ?? []).filter((i) => i.status === f).length}`}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="mb-2 text-sm text-amber-500">{error}{permissionHint(error)}</p>}
        {!ideas && !error && <p className="text-sm text-slate-500">Loading…</p>}
        {ideas && shown.length === 0 && <p className="text-sm text-slate-500">Nothing here.</p>}
        <ul className="space-y-3">
          {shown.map((idea) => (
            <li key={idea.id} className="rounded-xl border border-slate-800 p-3 light:border-slate-200">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{idea.title}</span>
                <span className="text-xs text-slate-500">
                  {idea.journey} · {idea.by || 'Someone'}
                  {idea.at && ` · ${idea.at.toLocaleDateString(undefined, { dateStyle: 'medium' })}`}
                </span>
              </div>
              {idea.description && <p className="mt-1 text-sm text-slate-400 light:text-slate-600">{idea.description}</p>}
              {idea.status === 'Declined' && idea.reason && <p className="mt-1 text-xs text-red-400">Declined: {idea.reason}</p>}
              {idea.status === 'Accepted' && <p className="mt-1 text-xs text-green-500">Added to the roadmap</p>}
              {canEdit && idea.status === 'New' && (
                <div className="mt-2">
                  {declining === idea.id ? (
                    <div className="flex flex-wrap gap-2">
                      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (shown to everyone)" className={`${input} min-w-[12rem] flex-1`} />
                      <button
                        type="button"
                        onClick={() => {
                          updateIdea(idea.id, { status: 'Declined', reason: reason.trim() }, user).catch((err) => setError(err.message))
                          setDeclining(null)
                          setReason('')
                        }}
                        className="rounded-full border border-red-500/50 px-3 py-1.5 text-xs text-red-400"
                      >
                        Decline
                      </button>
                      <button type="button" onClick={() => setDeclining(null)} className="rounded-full px-2 text-xs text-slate-400">
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const id = onAccept(idea)
                          updateIdea(idea.id, { status: 'Accepted', initiativeId: id }, user).catch((err) => setError(err.message))
                        }}
                        className="flex items-center gap-1 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        <Check size={13} /> Add to roadmap
                      </button>
                      <button type="button" onClick={() => setDeclining(idea.id)} className="flex items-center gap-1 rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300 light:border-slate-300 light:text-slate-600">
                        <X size={13} /> Decline
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

// ─── Decisions ─────────────────────────────────────────────────────────────
function DecisionsPanel({ canEdit, user, allInitiatives }) {
  const [decisions, setDecisions] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), title: '', detail: '', initiativeId: '' })
  const byId = useMemo(() => Object.fromEntries(allInitiatives.map((i) => [i.id, i])), [allInitiatives])

  useEffect(() => subscribeDecisions(setDecisions, (err) => setError(err.message)), [])

  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    try {
      await addDecision({ ...form, title: form.title.trim(), detail: form.detail.trim() }, user)
      setForm((f) => ({ ...f, title: '', detail: '', initiativeId: '' }))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      {canEdit ? (
        <form onSubmit={submit} className={`${card} space-y-3 self-start`}>
          <h3 className="text-sm font-semibold">Record a decision</h3>
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={input} aria-label="Decision date" />
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Moved Trade-In to Q3" className={input} aria-label="Decision" />
          <textarea rows={3} value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} placeholder="Why, and who agreed" className={input} aria-label="Decision detail" />
          <select value={form.initiativeId} onChange={(e) => setForm({ ...form, initiativeId: e.target.value })} className={input} aria-label="Related initiative">
            <option value="">No related initiative</option>
            {allInitiatives
              .filter((i) => !i.archived)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
          </select>
          <button type="submit" className={primary}>
            Add decision
          </button>
        </form>
      ) : (
        <div className={`${card} self-start text-sm text-slate-400`}>Decisions are recorded by editors.</div>
      )}
      <section className={card}>
        <h3 className="mb-3 text-sm font-semibold">Decision log</h3>
        {error && <p className="mb-2 text-sm text-amber-500">{error}{permissionHint(error)}</p>}
        {!decisions && !error && <p className="text-sm text-slate-500">Loading…</p>}
        {decisions?.length === 0 && <p className="text-sm text-slate-500">No decisions recorded yet.</p>}
        <ol className="space-y-3 border-l-2 border-slate-800 pl-4 light:border-slate-200">
          {decisions?.map((d) => (
            <li key={d.id}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold tabular-nums text-slate-400">{d.date}</span>
                {canEdit && (
                  <button type="button" onClick={() => deleteDecision(d.id).catch((err) => setError(err.message))} aria-label="Delete decision" className="text-slate-500 hover:text-red-400">
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              <div className="font-medium">{d.title}</div>
              {d.detail && <p className="text-sm text-slate-400 light:text-slate-600">{d.detail}</p>}
              <p className="text-xs text-slate-500">
                {d.initiativeId && byId[d.initiativeId] ? `${byId[d.initiativeId].title} · ` : ''}
                {d.by || 'Someone'}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

export default function PlanningView({ tab, onTabChange, initiatives, allInitiatives, canEdit, user, onOpen, onApplyPriorities, onAcceptIdea }) {
  const active = TABS.some((t) => t.key === tab) ? tab : 'stale'
  const staleCount = initiatives.filter((i) => isStale(i)).length
  return (
    <main className="mx-auto max-w-[1400px] px-4 pb-6 sm:px-6">
      <div className="-mx-4 mb-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 rounded-full border border-slate-700 bg-slate-800/60 p-1 light:border-slate-300 light:bg-white">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => onTabChange(key)}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${
                active === key ? 'bg-brand-600 text-white shadow' : 'text-slate-400 hover:text-slate-100 light:text-slate-500 light:hover:text-slate-800'
              }`}
            >
              <Icon size={15} /> {label}
              {key === 'stale' && staleCount > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold text-slate-950">{staleCount}</span>
              )}
            </button>
          ))}
        </div>
      </div>
      {active === 'stale' && <StalePanel initiatives={initiatives} onOpen={onOpen} />}
      {active === 'rice' && <RicePanel initiatives={initiatives} canEdit={canEdit} onOpen={onOpen} onApplyPriorities={onApplyPriorities} />}
      {active === 'capacity' && <CapacityPanel initiatives={initiatives} />}
      {active === 'goals' && <GoalsPanel initiatives={initiatives} onOpen={onOpen} />}
      {active === 'ideas' && <IdeasPanel canEdit={canEdit} user={user} onAccept={onAcceptIdea} />}
      {active === 'decisions' && <DecisionsPanel canEdit={canEdit} user={user} allInitiatives={allInitiatives} />}
    </main>
  )
}
