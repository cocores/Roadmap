import { useEffect, useMemo, useState } from 'react'
import AdminView from './components/AdminView'
import ArchivedPanel from './components/ArchivedPanel'
import Board from './components/Board'
import CompareView from './components/CompareView'
import DigestDialog from './components/DigestDialog'
import Controls from './components/Controls'
import Header from './components/Header'
import ImportDialog from './components/ImportDialog'
import InitiativeModal from './components/InitiativeModal'
import PlanningView from './components/PlanningView'
import ShortcutsDialog from './components/ShortcutsDialog'
import SignInScreen from './components/SignInScreen'
import StakeholderView from './components/StakeholderView'
import UndoToast from './components/UndoToast'
import {
  JOURNEYS,
  PMS,
  applyLists,
  bucketForMonth,
  firstMonthOfBucket,
  initiativeYear,
  sortByPriority,
} from './data/constants'
import { initialInitiatives } from './data/mockInitiatives'
import {
  batchWrite,
  createInitiative,
  fetchBackup,
  getPreset,
  normalizeInitiative,
  publishRoadmap,
  subscribeInitiatives,
  subscribeLists,
  subscribePublished,
  updateInitiative,
} from './lib/api'
import { useAccess } from './lib/auth'
import { downloadCsv, initiativesToCsv } from './lib/csv'
import { parseQuery, readInitialSettings, useSyncedSettings } from './lib/urlState'

const DEFAULT_SETTINGS = {
  page: 'board',
  year: new Date().getFullYear(),
  view: 'Quarter',
  layout: 'timeline',
  tl: 'journey',
  ptab: 'stale',
  pm: [],
  journey: [],
  cv: [],
  health: [],
  q: '',
  group: true,
}

export default function App() {
  const access = useAccess()
  const user = access.user?.email ?? null
  const canEdit = access.canEdit

  // Seeded with the mock data so the board isn't empty while Firestore is
  // loading, or if it's unreachable (rules deny access, network down).
  const [initiatives, setInitiatives] = useState(() =>
    initialInitiatives.map((i) => normalizeInitiative(i.id, i))
  )
  // null = still checking, true = live-synced with the database, false = local-only
  const [dbConnected, setDbConnected] = useState(null)
  const [settings, setSettings] = useState(() => readInitialSettings(DEFAULT_SETTINGS))
  const [theme, setTheme] = useState('dark')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingInitiative, setEditingInitiative] = useState(null)
  const [archivedPanelOpen, setArchivedPanelOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [digestOpen, setDigestOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  // Bumped whenever the editable lists (PMs, journeys…) load or change, so
  // everything re-renders with the new names.
  const [, setListsVersion] = useState(0)
  const [published, setPublished] = useState(undefined)
  const [showDraft, setShowDraft] = useState(false)
  const [toast, setToast] = useState(null)

  useSyncedSettings(settings)
  const set = (key) => (value) =>
    setSettings((s) => ({ ...s, [key]: typeof value === 'function' ? value(s[key]) : value }))

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
  }, [theme])

  // Keyboard shortcuts (ignored while typing in a field or with a dialog open).
  useEffect(() => {
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target
      if (t.closest?.('input, textarea, select, [contenteditable="true"]')) return
      if (document.querySelector('.fixed.inset-0')) {
        if (e.key === 'Escape') setShortcutsOpen(false)
        return
      }
      const go = (page) => setSettings((st) => ({ ...st, page }))
      const actions = {
        n: () => canEdit && (setEditingInitiative(null), setModalOpen(true)),
        '/': () => document.getElementById('roadmap-search')?.focus(),
        b: () => go('board'),
        s: () => go('stakeholder'),
        p: () => go('planning'),
        c: () => go('compare'),
        '[': () => setSettings((st) => ({ ...st, year: st.year - 1 })),
        ']': () => setSettings((st) => ({ ...st, year: st.year + 1 })),
        '?': () => setShortcutsOpen(true),
      }
      const action = actions[e.key]
      if (action) {
        e.preventDefault()
        action()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canEdit])

  // Replace every setting with a saved view's (filters, layout, year…).
  function applyQuery(query) {
    setSettings({ ...DEFAULT_SETTINGS, ...parseQuery(query), page: 'stakeholder' })
  }

  // Short links (?preset=<id>) load a saved view once access is settled.
  const presetId = settings.preset
  const canLoadPreset = access.status === 'open' || access.status === 'signedIn'
  useEffect(() => {
    if (!presetId || !canLoadPreset) return
    getPreset(presetId)
      .then((preset) => {
        if (preset) applyQuery(preset.query)
        else setSettings(({ preset: _drop, ...rest }) => rest)
      })
      .catch((err) => {
        console.error('Could not load saved view:', err)
        setSettings(({ preset: _drop, ...rest }) => rest)
      })
    // applyQuery only uses setSettings, which is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetId, canLoadPreset])

  const canRead = access.status === 'open' || access.status === 'signedIn'

  useEffect(() => {
    if (!canRead) return undefined
    return subscribeLists((lists) => {
      applyLists(lists)
      setListsVersion((v) => v + 1)
    })
  }, [canRead])

  useEffect(() => {
    if (!canRead) return undefined
    return subscribePublished(setPublished)
  }, [canRead])

  useEffect(() => {
    if (!canRead) return undefined
    return subscribeInitiatives(
      (loaded) => {
        setInitiatives(loaded)
        setDbConnected(true)
      },
      (err) => {
        console.error('Could not reach the database — using local demo data.', err)
        setDbConnected(false)
      }
    )
  }, [canRead])

  const byId = useMemo(() => Object.fromEntries(initiatives.map((i) => [i.id, i])), [initiatives])

  const archivedInitiatives = useMemo(() => initiatives.filter((i) => i.archived), [initiatives])

  // Everything except the year filter (Now/Next/Later spans years).
  const matchesFilters = useMemo(() => {
    const q = settings.q.trim().toLowerCase()
    return (i) => {
      if (i.archived) return false
      if (settings.pm.length && !settings.pm.includes(i.pm)) return false
      if (settings.journey.length && !settings.journey.includes(i.journey)) return false
      if (settings.cv.length && !settings.cv.includes(i.coreValue)) return false
      if (settings.health.length && !settings.health.includes(i.health)) return false
      if (q && !i.title.toLowerCase().includes(q) && !i.tags.some((t) => t.toLowerCase().includes(q))) return false
      return true
    }
  }, [settings.pm, settings.journey, settings.cv, settings.health, settings.q])

  const filteredAllYears = useMemo(() => initiatives.filter(matchesFilters), [initiatives, matchesFilters])
  const filtered = useMemo(
    () => filteredAllYears.filter((i) => initiativeYear(i) === settings.year),
    [filteredAllYears, settings.year]
  )
  const yearTotal = useMemo(
    () => initiatives.filter((i) => !i.archived && initiativeYear(i) === settings.year).length,
    [initiatives, settings.year]
  )

  function openNewModal() {
    setEditingInitiative(null)
    setModalOpen(true)
  }

  function openEditModal(initiative) {
    setEditingInitiative(initiative)
    setModalOpen(true)
  }

  function closeModal() {
    setModalOpen(false)
    setEditingInitiative(null)
  }

  // Every mutation updates local state immediately (so the board never waits
  // on the network); the live subscription then confirms it. Failures flip the
  // "Saved" indicator but never roll back or interrupt the user.
  function persist(promise) {
    promise
      .then(() => setDbConnected(true))
      .catch((err) => {
        console.error('Failed to save to the database:', err)
        setDbConnected(false)
      })
  }

  function applyLocal(patches) {
    setInitiatives((prev) => {
      const next = prev.map((i) => (patches[i.id] ? { ...i, ...patches[i.id] } : i))
      for (const [id, patch] of Object.entries(patches)) {
        if (!prev.some((i) => i.id === id)) next.push({ ...patch, id })
      }
      return next
    })
  }

  // Offers "Undo" for a few seconds after a change: restores the fields the
  // change touched to what they were.
  function offerUndo(message, patches) {
    const restore = {}
    for (const [id, patch] of Object.entries(patches)) {
      const before = byId[id]
      if (!before) continue
      restore[id] = Object.fromEntries(Object.keys(patch).map((k) => [k, before[k] ?? null]))
    }
    setToast({
      id: Date.now(),
      message,
      undo: () => {
        applyLocal(restore)
        persist(
          batchWrite(
            Object.entries(restore).map(([id, patch]) => ({ id, patch, before: { ...byId[id], ...patches[id] } })),
            user
          )
        )
        setToast(null)
      },
    })
  }

  function handleSave(data) {
    if (!canEdit) return
    if (data.id) {
      const before = byId[data.id]
      const patch = { ...data }
      if ((patch.statusNote ?? '') !== (before?.statusNote ?? '')) patch.statusNoteUpdatedAt = new Date().toISOString()
      applyLocal({ [data.id]: patch })
      persist(updateInitiative(data.id, patch, before, user))
      offerUndo(`Saved “${data.title}”`, { [data.id]: patch })
    } else {
      const newInitiative = normalizeInitiative(crypto.randomUUID(), {
        ...data,
        archived: false,
        statusNoteUpdatedAt: data.statusNote ? new Date().toISOString() : null,
      })
      applyLocal({ [newInitiative.id]: newInitiative })
      persist(createInitiative(newInitiative, user))
      setToast({
        id: Date.now(),
        message: `Created “${newInitiative.title}”`,
        undo: () => {
          applyLocal({ [newInitiative.id]: { archived: true } })
          persist(updateInitiative(newInitiative.id, { archived: true }, newInitiative, user))
          setToast(null)
        },
      })
    }
    closeModal()
  }

  function patchOne(id, patch, undoMessage) {
    if (!canEdit) return
    const before = byId[id]
    applyLocal({ [id]: patch })
    persist(updateInitiative(id, patch, before, user))
    if (undoMessage) offerUndo(undoMessage, { [id]: patch })
  }

  // Several initiatives at once (RICE priorities, renames, accepted ideas).
  function patchMany(patches, undoMessage) {
    if (!canEdit) return
    const items = Object.entries(patches)
      .filter(([id]) => byId[id])
      .map(([id, patch]) => ({ id, patch, before: byId[id] }))
    if (!items.length) return
    if (undoMessage) offerUndo(undoMessage, patches)
    applyLocal(patches)
    persist(batchWrite(items, user))
  }

  function handleRename(renames) {
    const patches = {}
    for (const i of initiatives) {
      for (const { field, from, to } of renames) {
        if (i[field] === from) patches[i.id] = { ...(patches[i.id] ?? {}), [field]: to }
      }
    }
    patchMany(patches)
  }

  function handleAcceptIdea(idea) {
    const initiative = normalizeInitiative(crypto.randomUUID(), {
      title: idea.title,
      description: idea.description ?? '',
      pm: PMS[0]?.name,
      journey: idea.journey || JOURNEYS[0]?.name,
      status: 'Planned',
      health: 'Green',
      // Start of next quarter (or Q4 if we're already there).
      startMonth: Math.min(9, (Math.floor(new Date().getMonth() / 3) + 1) * 3),
      year: settings.year,
      archived: false,
    })
    applyLocal({ [initiative.id]: initiative })
    persist(createInitiative(initiative, user))
    setToast({ id: Date.now(), message: `Added “${initiative.title}” to the roadmap — open it to assign a PM and timing` })
    return initiative.id
  }

  async function handlePublish() {
    try {
      await publishRoadmap(initiatives.filter((i) => !i.archived), user)
      setToast({ id: Date.now(), message: 'Published — stakeholders now see this version' })
    } catch (err) {
      setToast({ id: Date.now(), message: `Couldn't publish: ${err.message}` })
    }
  }

  async function handleBackup() {
    const data = await fetchBackup()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `roadmap-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function handleArchive(id) {
    patchOne(id, { archived: true }, `Archived “${byId[id]?.title ?? 'initiative'}”`)
    closeModal()
  }

  function handleRestore(id) {
    patchOne(id, { archived: false })
  }

  // Hiding a journey row = deselecting it in the Journey filter.
  function handleHideJourney(name) {
    set('journey')((prev) => {
      const current = prev.length ? prev : JOURNEYS.map((j) => j.name)
      return current.filter((j) => j !== name)
    })
  }

  // Keep a card's end month the same distance after its start when it moves.
  function movePatch(initiative, startMonth, journey) {
    const patch = { startMonth, ...(journey ? { journey } : {}) }
    if (initiative.endMonth != null) {
      patch.endMonth = Math.min(11, startMonth + (initiative.endMonth - initiative.startMonth))
    }
    return patch
  }

  function handleMove(id, bucket, journey) {
    const initiative = byId[id]
    if (!initiative) return
    const startMonth = firstMonthOfBucket(bucket, settings.view)
    if (bucketForMonth(initiative.startMonth, settings.view) === bucket && (!journey || journey === initiative.journey)) return
    patchOne(id, movePatch(initiative, startMonth, journey), `Moved “${initiative.title}” to ${bucket}`)
  }

  // Drop `draggedId` just above `targetId`: it joins the target's bucket (and
  // journey row, when grouped), and every card in that cell is renumbered
  // 1..n in its new order.
  function handleReorder(draggedId, targetId) {
    if (!canEdit || draggedId === targetId) return
    const dragged = byId[draggedId]
    const target = byId[targetId]
    if (!dragged || !target) return
    const bucket = bucketForMonth(target.startMonth, settings.view)
    const sameCell = (i) =>
      bucketForMonth(i.startMonth, settings.view) === bucket && (!settings.group || i.journey === target.journey)

    const cell = sortByPriority(filtered.filter((i) => sameCell(i) && i.id !== draggedId))
    const insertAt = cell.findIndex((i) => i.id === targetId)
    cell.splice(insertAt, 0, dragged)

    const items = []
    const patches = {}
    cell.forEach((i, idx) => {
      const patch = { priority: idx + 1 }
      if (i.id === draggedId && !sameCell(dragged)) {
        Object.assign(patch, movePatch(dragged, target.startMonth, settings.group ? target.journey : null))
      }
      const before = byId[i.id]
      if (Object.entries(patch).some(([k, v]) => before[k] !== v)) {
        patches[i.id] = patch
        // Only the card you dragged gets a history entry; the renumbering of
        // its neighbours would just be noise.
        items.push({ id: i.id, patch, before, log: i.id === draggedId })
      }
    })
    if (!items.length) return
    offerUndo(`Re-ranked “${dragged.title}”`, patches)
    applyLocal(patches)
    persist(batchWrite(items, user))
  }

  function handleImport(rows) {
    if (!canEdit || !rows.length) return
    const patches = {}
    const items = rows.map(({ id, data, isNew }) => {
      patches[id] = isNew ? normalizeInitiative(id, data) : data
      return { id, patch: patches[id], before: byId[id], isNew }
    })
    applyLocal(patches)
    persist(batchWrite(items, user))
  }

  function handleExport() {
    const year = new Date().toISOString().slice(0, 10)
    downloadCsv(`roadmap-${year}.csv`, initiativesToCsv(initiatives.filter((i) => !i.archived)))
  }

  // Stakeholders see the last published version; editors can switch to the
  // live draft. With nothing published yet, everyone sees live data.
  const viewingPublished = !!published && !(canEdit && showDraft)
  const stakeSource = viewingPublished ? published.initiatives : initiatives
  const stakeAllYears = stakeSource.filter(matchesFilters)
  const stakeYear = stakeAllYears.filter((i) => initiativeYear(i) === settings.year)
  const comparable = (list) =>
    JSON.stringify(
      list
        .filter((i) => !i.archived)
        .map(({ updatedAt: _u, ...rest }) => rest)
        .sort((a, b) => a.id.localeCompare(b.id))
    )
  const hasUnpublished = canEdit && (!published || comparable(published.initiatives) !== comparable(initiatives))

  if (access.status === 'loading' || access.status === 'signedOut') {
    return <SignInScreen loading={access.status === 'loading'} />
  }

  const controls = (
    <Controls
      page={settings.page}
      view={settings.view}
      onViewChange={set('view')}
      year={settings.year}
      onYearChange={set('year')}
      pmFilter={settings.pm}
      onPmFilterChange={set('pm')}
      journeyFilter={settings.journey}
      onJourneyFilterChange={set('journey')}
      coreValueFilter={settings.cv}
      onCoreValueFilterChange={set('cv')}
      healthFilter={settings.health}
      onHealthFilterChange={set('health')}
      search={settings.q}
      onSearchChange={set('q')}
      groupByJourney={settings.group}
      onToggleGroup={() => set('group')((g) => !g)}
      visibleCount={filtered.length}
      totalCount={yearTotal}
    />
  )

  return (
    <div className="min-h-screen bg-slate-950 font-sans print:bg-white text-slate-100 light:bg-paper light:text-slate-900">
      <Header
        page={settings.page}
        onPageChange={set('page')}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onNewInitiative={canEdit ? openNewModal : null}
        archivedCount={archivedInitiatives.length}
        onOpenArchive={() => setArchivedPanelOpen(true)}
        onExportCsv={handleExport}
        onImportCsv={canEdit ? () => setImportOpen(true) : null}
        onOpenDigest={() => setDigestOpen(true)}
        onBackup={handleBackup}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenAdmin={canEdit ? () => set('page')('admin') : null}
        dbConnected={dbConnected}
        access={access}
      />

      {settings.page === 'board' && (
        <>
          {controls}
          <main className="mx-auto max-w-[1600px] px-4 pb-4 sm:px-6 sm:pb-5">
            <Board
              initiatives={filtered}
              byId={byId}
              view={settings.view}
              groupByJourney={settings.group}
              journeyFilter={settings.journey}
              onHideJourney={handleHideJourney}
              onCardClick={openEditModal}
              onMove={canEdit ? handleMove : null}
              onReorder={canEdit ? handleReorder : null}
            />
          </main>
        </>
      )}

      {settings.page === 'stakeholder' && (
        <>
          {controls}
          <StakeholderView
            initiatives={stakeYear}
            initiativesAllYears={stakeAllYears}
            publishInfo={{
              published,
              viewingPublished,
              hasUnpublished,
              onToggleDraft: () => setShowDraft((d) => !d),
              onPublish: handlePublish,
            }}
            byId={byId}
            year={settings.year}
            settings={settings}
            onSettingsChange={(key, value) => set(key)(value)}
            onApplyQuery={applyQuery}
            canEdit={canEdit}
            user={user}
            onCardClick={openEditModal}
          />
        </>
      )}

      {settings.page === 'planning' && (
        <>
          {controls}
          <PlanningView
            tab={settings.ptab}
            onTabChange={set('ptab')}
            initiatives={filtered}
            allInitiatives={initiatives}
            canEdit={canEdit}
            user={user}
            onOpen={openEditModal}
            onApplyPriorities={(patches) => patchMany(patches, 'Updated priorities from RICE')}
            onAcceptIdea={handleAcceptIdea}
          />
        </>
      )}

      {settings.page === 'admin' && (
        <AdminView initiatives={initiatives} canEdit={canEdit} user={user} onRename={handleRename} />
      )}

      {settings.page === 'compare' && (
        <CompareView initiatives={initiatives} canEdit={canEdit} user={user} onCardClick={openEditModal} />
      )}

      {modalOpen && (
        <InitiativeModal
          key={editingInitiative ? editingInitiative.id : 'new'}
          view={settings.view}
          defaultYear={settings.year}
          initiative={editingInitiative ? byId[editingInitiative.id] ?? editingInitiative : null}
          allInitiatives={initiatives}
          readOnly={!canEdit}
          user={user}
          onClose={closeModal}
          onSave={handleSave}
          onArchive={handleArchive}
        />
      )}

      {archivedPanelOpen && (
        <ArchivedPanel
          initiatives={archivedInitiatives}
          onClose={() => setArchivedPanelOpen(false)}
          onRestore={canEdit ? handleRestore : null}
        />
      )}

      {digestOpen && <DigestDialog initiatives={initiatives} onClose={() => setDigestOpen(false)} />}
      {shortcutsOpen && <ShortcutsDialog canEdit={canEdit} onClose={() => setShortcutsOpen(false)} />}
      {toast && <UndoToast key={toast.id} toast={toast} onDismiss={() => setToast(null)} />}

      {importOpen && (
        <ImportDialog existing={initiatives} onClose={() => setImportOpen(false)} onImport={handleImport} />
      )}
    </div>
  )
}
