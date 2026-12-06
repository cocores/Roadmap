import { Plus, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { COLOR_CLASSES, DEFAULT_CAPACITY, PALETTE, currentLists } from '../data/constants'
import { saveLists } from '../lib/api'

const input =
  'rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1.5 text-sm text-slate-100 outline-none focus:border-brand-500 light:border-slate-300 light:bg-white light:text-slate-800'

// Rows remember the name they were loaded with (`orig`), so a rename can be
// carried over to every initiative that uses the old name.
function withOrig(list) {
  return list.map((x) => ({ ...x, orig: x.name }))
}

function NamedList({ title, hint, rows, onChange, usage, withColor = true, field }) {
  const set = (idx, patch) => onChange(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 light:border-slate-200 light:bg-white">
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      <div className="mt-3 space-y-2">
        {rows.map((row, idx) => {
          const used = row.orig ? usage(field, row.orig) : 0
          return (
            <div key={row.id ?? idx} className="flex flex-wrap items-center gap-2">
              {withColor && <span className={`h-3 w-3 shrink-0 rounded-full ${COLOR_CLASSES[row.color]?.solid ?? 'bg-slate-500'}`} />}
              <input
                value={row.name}
                onChange={(e) => set(idx, { name: e.target.value })}
                aria-label={`${title} name`}
                className={`${input} min-w-[8rem] flex-1`}
              />
              {withColor && (
                <select value={row.color} onChange={(e) => set(idx, { color: e.target.value })} aria-label="Color" className={`${input} w-28 shrink-0`}>
                  {PALETTE.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
              <span className="w-20 text-right text-xs text-slate-500">{field ? `${used} in use` : ''}</span>
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                disabled={used > 0}
                title={used > 0 ? 'Still used by initiatives — reassign them first' : 'Remove'}
                aria-label="Remove"
                className="rounded-full p-1.5 text-slate-500 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Trash2 size={15} />
              </button>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        onClick={() =>
          onChange([
            ...rows,
            { id: crypto.randomUUID(), name: '', ...(withColor ? { color: PALETTE[rows.length % PALETTE.length] } : {}) },
          ])
        }
        className="mt-3 flex items-center gap-1.5 rounded-full border border-dashed border-slate-600 px-3 py-1.5 text-xs text-slate-400 hover:border-brand-500 hover:text-slate-200 light:border-slate-300"
      >
        <Plus size={13} /> Add
      </button>
    </section>
  )
}

export default function AdminView({ initiatives, canEdit, user, onRename }) {
  const [lists, setLists] = useState(() => {
    const l = currentLists()
    return { ...l, pms: withOrig(l.pms), journeys: withOrig(l.journeys), coreValues: withOrig(l.coreValues) }
  })
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)

  const usage = (field, name) => initiatives.filter((i) => i[field] === name).length
  const set = (key) => (value) => setLists((l) => ({ ...l, [key]: value }))

  async function handleSave() {
    setStatus('')
    const clean = (rows) => rows.map((r) => ({ ...r, name: r.name.trim() })).filter((r) => r.name)
    const pms = clean(lists.pms)
    const journeys = clean(lists.journeys)
    const coreValues = clean(lists.coreValues)
    const goals = clean(lists.goals)
    for (const [label, rows] of [['PM', pms], ['Journey', journeys], ['Core value', coreValues], ['Goal', goals]]) {
      const names = rows.map((r) => r.name.toLowerCase())
      if (new Set(names).size !== names.length) return setStatus(`Two ${label.toLowerCase()}s have the same name.`)
    }
    if (!pms.length || !journeys.length) return setStatus('Keep at least one PM and one journey.')

    const renames = []
    for (const [field, rows] of [['pm', pms], ['journey', journeys], ['coreValue', coreValues]]) {
      for (const r of rows) if (r.orig && r.orig !== r.name) renames.push({ field, from: r.orig, to: r.name })
    }
    const strip = (rows) => rows.map(({ orig: _orig, ...rest }) => rest)
    const capacity = Object.fromEntries(
      pms.map((p) => [p.name, Number(lists.capacity[p.orig ?? p.name] ?? lists.capacity[p.name] ?? DEFAULT_CAPACITY)])
    )
    setSaving(true)
    try {
      await saveLists({ pms: strip(pms), journeys: strip(journeys), coreValues: strip(coreValues), goals: strip(goals), capacity }, user)
      if (renames.length) onRename(renames)
      setLists((l) => ({ ...l, pms: withOrig(strip(pms)), journeys: withOrig(strip(journeys)), coreValues: withOrig(strip(coreValues)), goals, capacity }))
      setStatus(renames.length ? `Saved. Renamed ${renames.length} item(s) on existing initiatives.` : 'Saved.')
    } catch (err) {
      setStatus(`${err.message}${/permission/i.test(err.message) ? ' — publish the updated Firestore rules (firestore.rules).' : ''}`)
    } finally {
      setSaving(false)
    }
  }

  if (!canEdit) {
    return <main className="mx-auto max-w-3xl px-4 py-8 text-sm text-slate-400 sm:px-6">Only editors can change these settings.</main>
  }

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Admin settings</h2>
          <p className="text-sm text-slate-400 light:text-slate-500">
            Manage the lists used across the roadmap. Renaming updates every initiative that uses the old name.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
        >
          <Save size={15} /> {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
      {status && <p className="text-sm text-amber-500">{status}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <NamedList title="PMs" rows={lists.pms} onChange={set('pms')} usage={usage} field="pm" />
        <NamedList title="Customer journeys" rows={lists.journeys} onChange={set('journeys')} usage={usage} field="journey" />
        <NamedList title="Core values" rows={lists.coreValues} onChange={set('coreValues')} usage={usage} field="coreValue" />
        <NamedList
          title="Company goals"
          hint="Initiatives can be linked to these; the Planning and Stakeholder pages show coverage."
          rows={lists.goals}
          onChange={set('goals')}
          usage={() => 0}
          withColor={false}
        />
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 light:border-slate-200 light:bg-white">
        <h3 className="text-sm font-semibold">Capacity per quarter</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Person-months each PM&apos;s team can take on per quarter. Compared with initiatives&apos; RICE effort on the Planning page.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {lists.pms.map((p) => {
            const key = p.orig ?? p.name
            return (
              <label key={p.id ?? key} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{p.name || 'New PM'}</span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={lists.capacity[key] ?? DEFAULT_CAPACITY}
                  onChange={(e) => setLists((l) => ({ ...l, capacity: { ...l.capacity, [key]: e.target.value } }))}
                  className={`${input} w-24 shrink-0`}
                />
              </label>
            )
          })}
        </div>
      </section>
    </main>
  )
}
