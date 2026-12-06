import {
  addDoc,
  collection,
  limit,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { DEFAULT_YEAR } from '../data/constants'
import { initialInitiatives } from '../data/mockInitiatives'
import { app } from './firebase'

// Firestore rejects `undefined` field values by default; the modal can produce
// them for optional fields, so drop them instead of failing the write.
export const db = initializeFirestore(app, { ignoreUndefinedProperties: true })

const initiativesCol = collection(db, 'initiatives')
const changesCol = collection(db, 'changes')
const snapshotsCol = collection(db, 'snapshots')
const presetsCol = collection(db, 'presets')

// Fields tracked in change history (everything a person edits).
const TRACKED_FIELDS = [
  'title', 'description', 'pm', 'journey', 'coreValue', 'status', 'health',
  'progress', 'impact', 'tags', 'startMonth', 'endMonth', 'year', 'priority',
  'blockedBy', 'statusNote', 'milestones', 'goals', 'reach', 'impactScore', 'confidence', 'effort',
  'trackerLink', 'confluenceLink', 'archived',
]

export function normalizeInitiative(id, d) {
  return {
    id,
    title: d.title ?? '',
    description: d.description ?? '',
    pm: d.pm,
    journey: d.journey,
    coreValue: d.coreValue ?? null,
    status: d.status,
    health: d.health ?? null,
    progress: d.progress ?? 0,
    impact: d.impact ?? '',
    tags: d.tags ?? [],
    startMonth: d.startMonth ?? 0,
    endMonth: d.endMonth ?? null,
    year: d.year ?? DEFAULT_YEAR,
    priority: d.priority ?? null,
    blockedBy: d.blockedBy ?? [],
    statusNote: d.statusNote ?? '',
    milestones: d.milestones ?? [],
    goals: d.goals ?? [],
    reach: d.reach ?? null,
    impactScore: d.impactScore ?? null,
    confidence: d.confidence ?? null,
    effort: d.effort ?? null,
    statusNoteUpdatedAt: d.statusNoteUpdatedAt ?? null,
    // Firestore Timestamp → milliseconds (kept as a plain number so the
    // object can be copied into snapshots and published versions).
    updatedAt: d.updatedAt?.toMillis?.() ?? (typeof d.updatedAt === 'number' ? d.updatedAt : null),
    trackerLink: d.trackerLink ?? null,
    confluenceLink: d.confluenceLink ?? null,
    archived: d.archived ?? false,
  }
}

function initiativeFields({ id: _id, updatedAt: _updatedAt, ...rest }) {
  return rest
}

function sameValue(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

// Field-level diff between an initiative before and after an edit.
export function diffInitiative(before, after) {
  const changes = []
  for (const field of TRACKED_FIELDS) {
    if (!(field in after)) continue
    if (!sameValue(before?.[field], after[field])) {
      changes.push({ field, from: before?.[field] ?? null, to: after[field] ?? null })
    }
  }
  return changes
}

// History writes are best-effort: a failure (e.g. rules not yet updated to
// allow the `changes` collection) is logged but never blocks the edit itself.
function logChange(entry) {
  addDoc(changesCol, { ...entry, at: serverTimestamp() }).catch((err) =>
    console.warn('Could not record change history:', err.message)
  )
}

// Live subscription: calls onData with every initiative whenever anything
// changes (including edits made by other people). Seeds the demo data the
// first time it sees an empty collection.
export function subscribeInitiatives(onData, onError) {
  let seeded = false
  let heardFromServer = false
  // Offline, the SDK never errors — it just waits. Report it as unreachable
  // after a few seconds (the listener stays open and recovers on its own).
  const timer = setTimeout(() => {
    if (!heardFromServer) onError(new Error('Firestore did not respond within 8s'))
  }, 8000)

  const unsubscribe = onSnapshot(
    initiativesCol,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (!snapshot.metadata.fromCache) heardFromServer = true
      // An empty result from the local cache just means "nothing cached yet",
      // not "the roadmap is empty" — keep showing what we have.
      if (snapshot.empty && snapshot.metadata.fromCache) return
      if (snapshot.empty && !seeded) {
        seeded = true
        seedInitiatives().catch(onError)
        return
      }
      onData(
        snapshot.docs
          .map((d) => normalizeInitiative(d.id, d.data()))
          .sort((a, b) => a.year - b.year || a.startMonth - b.startMonth || a.title.localeCompare(b.title))
      )
    },
    onError
  )
  return () => {
    clearTimeout(timer)
    unsubscribe()
  }
}

async function seedInitiatives() {
  const batch = writeBatch(db)
  for (const initiative of initialInitiatives) {
    batch.set(doc(initiativesCol, initiative.id), {
      ...initiativeFields(normalizeInitiative(initiative.id, initiative)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  }
  await batch.commit()
}

export async function createInitiative(initiative, user) {
  await setDoc(doc(initiativesCol, initiative.id), {
    ...initiativeFields(initiative),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  logChange({ initiativeId: initiative.id, title: initiative.title, by: user ?? null, type: 'created', changes: [] })
  return initiative
}

// `before` is the initiative as it was, used to record what changed.
export async function updateInitiative(id, patch, before, user) {
  await updateDoc(doc(initiativesCol, id), {
    ...initiativeFields(patch),
    updatedAt: serverTimestamp(),
  })
  const changes = diffInitiative(before, patch)
  if (changes.length) {
    logChange({ initiativeId: id, title: patch.title ?? before?.title ?? '', by: user ?? null, type: 'updated', changes })
  }
  return { id, ...patch }
}

// Several updates in one atomic write (used by drag-to-reorder and CSV import).
// Each item: { id, patch, before, isNew }.
export async function batchWrite(items, user) {
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(db)
    for (const { id, patch, isNew } of items.slice(i, i + 400)) {
      const ref = doc(initiativesCol, id)
      if (isNew) {
        batch.set(ref, { ...initiativeFields(patch), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      } else {
        batch.update(ref, { ...initiativeFields(patch), updatedAt: serverTimestamp() })
      }
    }
    await batch.commit()
  }
  for (const { id, patch, before, isNew, log = true } of items) {
    if (!log) continue
    if (isNew) {
      logChange({ initiativeId: id, title: patch.title, by: user ?? null, type: 'created', changes: [] })
    } else {
      const changes = diffInitiative(before, patch)
      if (changes.length) logChange({ initiativeId: id, title: patch.title ?? before?.title ?? '', by: user ?? null, type: 'updated', changes })
    }
  }
}

export async function fetchHistory(initiativeId) {
  // Single-field filter + client-side sort, so no composite index is needed.
  const snapshot = await getDocs(query(changesCol, where('initiativeId', '==', initiativeId)))
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data(), at: d.data().at?.toDate?.() ?? null }))
    .sort((a, b) => (b.at?.getTime() ?? Infinity) - (a.at?.getTime() ?? Infinity))
}

export async function saveSnapshot(name, initiatives, user) {
  const ref = await addDoc(snapshotsCol, {
    name,
    by: user ?? null,
    createdAt: serverTimestamp(),
    initiatives: initiatives.map((i) => ({ ...i })),
  })
  return ref.id
}

export async function listSnapshots() {
  const snapshot = await getDocs(query(snapshotsCol, orderBy('createdAt', 'desc')))
  return snapshot.docs.map((d) => {
    const data = d.data()
    return {
      id: d.id,
      name: data.name,
      by: data.by ?? null,
      createdAt: data.createdAt?.toDate?.() ?? null,
      initiatives: (data.initiatives ?? []).map((i) => normalizeInitiative(i.id, i)),
    }
  })
}

// ─── Stakeholder page: executive summary (one per year) ────────────────────
export function subscribeSummary(year, onData) {
  return onSnapshot(
    doc(db, 'summaries', String(year)),
    (snap) => {
      const d = snap.data()
      onData(d ? { text: d.text ?? '', by: d.by ?? null, at: d.at?.toDate?.() ?? null } : { text: '', by: null, at: null })
    },
    () => onData(null)
  )
}

export function saveSummary(year, text, user) {
  return setDoc(doc(db, 'summaries', String(year)), { text, by: user ?? null, at: serverTimestamp() })
}

// ─── Audience presets: named, shareable stakeholder views ──────────────────
export async function listPresets() {
  const snapshot = await getDocs(query(presetsCol, orderBy('name')))
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function getPreset(id) {
  const snap = await getDoc(doc(presetsCol, id))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}

export async function savePreset(name, settingsQuery, user) {
  const ref = await addDoc(presetsCol, { name, query: settingsQuery, by: user ?? null, createdAt: serverTimestamp() })
  return ref.id
}

export function deletePreset(id) {
  return deleteDoc(doc(presetsCol, id))
}

// ─── Editable lists (Admin page) ───────────────────────────────────────────
export function subscribeLists(onData) {
  return onSnapshot(
    doc(db, 'settings', 'lists'),
    (snap) => onData(snap.exists() ? snap.data() : null),
    () => onData(null)
  )
}

export function saveLists(lists, user) {
  return setDoc(doc(db, 'settings', 'lists'), { ...lists, by: user ?? null, at: serverTimestamp() })
}

// ─── Comments on initiatives ───────────────────────────────────────────────
const commentsCol = collection(db, 'comments')

export function subscribeComments(initiativeId, onData, onError) {
  return onSnapshot(
    query(commentsCol, where('initiativeId', '==', initiativeId)),
    (snap) =>
      onData(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data(), at: d.data().at?.toDate?.() ?? null }))
          .sort((a, b) => (a.at?.getTime() ?? Infinity) - (b.at?.getTime() ?? Infinity))
      ),
    onError
  )
}

export function addComment(initiativeId, text, user) {
  return addDoc(commentsCol, { initiativeId, text, by: user ?? null, at: serverTimestamp() })
}

// ─── Idea intake ───────────────────────────────────────────────────────────
const ideasCol = collection(db, 'ideas')

export function subscribeIdeas(onData, onError) {
  return onSnapshot(
    ideasCol,
    (snap) =>
      onData(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data(), at: d.data().at?.toDate?.() ?? null }))
          .sort((a, b) => (b.at?.getTime() ?? Infinity) - (a.at?.getTime() ?? Infinity))
      ),
    onError
  )
}

export function addIdea(idea, user) {
  return addDoc(ideasCol, { ...idea, status: 'New', by: user ?? null, at: serverTimestamp() })
}

export function updateIdea(id, patch, user) {
  return updateDoc(doc(ideasCol, id), { ...patch, triagedBy: user ?? null, triagedAt: serverTimestamp() })
}

// ─── Decision log ──────────────────────────────────────────────────────────
const decisionsCol = collection(db, 'decisions')

export function subscribeDecisions(onData, onError) {
  return onSnapshot(
    decisionsCol,
    (snap) =>
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))),
    onError
  )
}

export function addDecision(decision, user) {
  return addDoc(decisionsCol, { ...decision, by: user ?? null, at: serverTimestamp() })
}

export function deleteDecision(id) {
  return deleteDoc(doc(decisionsCol, id))
}

// ─── Draft vs published ────────────────────────────────────────────────────
// Stakeholders see the last published copy; editors keep planning live.
export function subscribePublished(onData) {
  return onSnapshot(
    doc(db, 'published', 'current'),
    (snap) => {
      if (!snap.exists()) return onData(null)
      const d = snap.data()
      onData({
        by: d.by ?? null,
        at: d.at?.toDate?.() ?? null,
        initiatives: (d.initiatives ?? []).map((i) => normalizeInitiative(i.id, i)),
      })
    },
    () => onData(null)
  )
}

export function publishRoadmap(initiatives, user) {
  return setDoc(doc(db, 'published', 'current'), {
    by: user ?? null,
    at: serverTimestamp(),
    initiatives: initiatives.map((i) => ({ ...i })),
  })
}

// ─── Weekly digest ─────────────────────────────────────────────────────────
export async function fetchChangesSince(date) {
  const snapshot = await getDocs(query(changesCol, where('at', '>=', date), orderBy('at', 'desc'), limit(500)))
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data(), at: d.data().at?.toDate?.() ?? null }))
}

// ─── Backup ────────────────────────────────────────────────────────────────
// Everything the app stores, as plain JSON (timestamps → ISO strings).
export async function fetchBackup() {
  const plain = (v) => {
    if (v?.toDate) return v.toDate().toISOString()
    if (Array.isArray(v)) return v.map(plain)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
    return v
  }
  const out = { exportedAt: new Date().toISOString(), collections: {} }
  for (const name of ['initiatives', 'changes', 'snapshots', 'summaries', 'presets', 'comments', 'ideas', 'decisions', 'settings', 'published']) {
    try {
      const snap = await getDocs(collection(db, name))
      out.collections[name] = snap.docs.map((d) => ({ id: d.id, ...plain(d.data()) }))
    } catch (err) {
      out.collections[name] = { error: err.message }
    }
  }
  return out
}
