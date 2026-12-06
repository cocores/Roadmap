export const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

// Initiatives created before the Year field existed have no `year`; they
// belong to the roadmap year they were planned in.
export const DEFAULT_YEAR = 2026

export function initiativeYear(initiative) {
  return initiative.year ?? DEFAULT_YEAR
}

// Years offered in the editor: a couple back and several ahead of today,
// plus any year already in use so existing values always show.
export function yearOptions(...extraYears) {
  const current = new Date().getFullYear()
  const years = new Set(extraYears.filter((y) => Number.isInteger(y)))
  for (let y = current - 2; y <= current + 5; y++) years.add(y)
  return [...years].sort((a, b) => a - b)
}

export const TIME_VIEWS = {
  Month: { label: 'Month', buckets: MONTHS },
  Quarter: { label: 'Quarter', buckets: ['Q1', 'Q2', 'Q3', 'Q4'] },
  Half: { label: 'H1/H2', buckets: ['H1', 'H2'] },
}

export const PMS = [
  { name: 'Steven', color: 'sky' },
  { name: 'Jerel', color: 'violet' },
  { name: 'Sijia', color: 'amber' },
  { name: 'Timothy', color: 'emerald' },
  { name: 'Kiva', color: 'rose' },
]

export const JOURNEYS = [
  { name: 'Learn & Decide', color: 'indigo' },
  { name: 'Buy', color: 'emerald' },
  { name: 'Post Purchase', color: 'cyan' },
  { name: 'Discovery', color: 'fuchsia' },
  { name: 'B2B', color: 'orange' },
  { name: 'Used', color: 'lime' },
  { name: 'Marketing', color: 'pink' },
  { name: 'Site Support', color: 'blue' },
]

// ─── Editable lists ────────────────────────────────────────────────────────
// PMS, JOURNEYS and CORE_VALUES above are the defaults. Editors can change
// them on the Admin page; the saved lists (Firestore settings/lists) are
// copied into these same arrays in place, so every import sees them.
// GOALS: company goals initiatives can support. CAPACITY: person-months
// each PM can take on per quarter (DEFAULT_CAPACITY when not set).
export const GOALS = []
export const CAPACITY = {}
export const DEFAULT_CAPACITY = 3

function replaceAll(target, items) {
  target.splice(0, target.length, ...items)
}

export function applyLists(lists) {
  if (!lists) return
  if (Array.isArray(lists.pms) && lists.pms.length) replaceAll(PMS, lists.pms)
  if (Array.isArray(lists.journeys) && lists.journeys.length) replaceAll(JOURNEYS, lists.journeys)
  if (Array.isArray(lists.coreValues)) replaceAll(CORE_VALUES, lists.coreValues)
  if (Array.isArray(lists.goals)) replaceAll(GOALS, lists.goals)
  if (lists.capacity && typeof lists.capacity === 'object') {
    for (const k of Object.keys(CAPACITY)) delete CAPACITY[k]
    Object.assign(CAPACITY, lists.capacity)
  }
}

export function currentLists() {
  return {
    pms: PMS.map((x) => ({ ...x })),
    journeys: JOURNEYS.map((x) => ({ ...x })),
    coreValues: CORE_VALUES.map((x) => ({ ...x })),
    goals: GOALS.map((x) => ({ ...x })),
    capacity: { ...CAPACITY },
  }
}

// Colors offered when adding a PM, journey or core value.
export const PALETTE = ['brand', 'sky', 'violet', 'amber', 'emerald', 'rose', 'indigo', 'cyan', 'fuchsia', 'orange', 'lime', 'pink', 'blue', 'teal', 'purple', 'yellow', 'slate']

export const STATUSES = [
  { name: 'Planned', color: 'slate' },
  { name: 'In Progress', color: 'blue' },
  { name: 'Blocked', color: 'red' },
  { name: 'Live', color: 'green' },
]

// Stop-light project health.
export const HEALTH = [
  { name: 'Green', color: 'green' },
  { name: 'Yellow', color: 'yellow' },
  { name: 'Red', color: 'red' },
]

// B&H's four stated core values, offered as an optional tag on initiatives.
export const CORE_VALUES = [
  { name: 'Be Honest', color: 'purple' },
  { name: 'Put the Customer First', color: 'brand' },
  { name: 'Expertise and Support', color: 'teal' },
  { name: 'Transparency', color: 'yellow' },
]

// Tailwind can't see dynamically-built class strings, so every color used
// above must have its class combinations spelled out here to survive the
// production build's class-scan.
export const COLOR_CLASSES = {
  sky: { badge: 'bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-500/30 light:bg-sky-500/10 light:text-sky-700 light:ring-sky-500/40', solid: 'bg-sky-500', ring: 'ring-sky-400', text: 'text-sky-400' },
  violet: { badge: 'bg-violet-500/15 text-violet-300 ring-1 ring-inset ring-violet-500/30 light:bg-violet-500/10 light:text-violet-700 light:ring-violet-500/40', solid: 'bg-violet-500', ring: 'ring-violet-400', text: 'text-violet-400' },
  amber: { badge: 'bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-500/30 light:bg-amber-500/10 light:text-amber-700 light:ring-amber-500/40', solid: 'bg-amber-500', ring: 'ring-amber-400', text: 'text-amber-400' },
  emerald: { badge: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/30 light:bg-emerald-500/10 light:text-emerald-700 light:ring-emerald-500/40', solid: 'bg-emerald-500', ring: 'ring-emerald-400', text: 'text-emerald-400' },
  rose: { badge: 'bg-rose-500/15 text-rose-300 ring-1 ring-inset ring-rose-500/30 light:bg-rose-500/10 light:text-rose-700 light:ring-rose-500/40', solid: 'bg-rose-500', ring: 'ring-rose-400', text: 'text-rose-400' },
  indigo: { badge: 'bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-500/30 light:bg-indigo-500/10 light:text-indigo-700 light:ring-indigo-500/40', solid: 'bg-indigo-500', ring: 'ring-indigo-400', text: 'text-indigo-400' },
  cyan: { badge: 'bg-cyan-500/15 text-cyan-300 ring-1 ring-inset ring-cyan-500/30 light:bg-cyan-500/10 light:text-cyan-700 light:ring-cyan-500/40', solid: 'bg-cyan-500', ring: 'ring-cyan-400', text: 'text-cyan-400' },
  fuchsia: { badge: 'bg-fuchsia-500/15 text-fuchsia-300 ring-1 ring-inset ring-fuchsia-500/30 light:bg-fuchsia-500/10 light:text-fuchsia-700 light:ring-fuchsia-500/40', solid: 'bg-fuchsia-500', ring: 'ring-fuchsia-400', text: 'text-fuchsia-400' },
  orange: { badge: 'bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-500/30 light:bg-orange-500/10 light:text-orange-700 light:ring-orange-500/40', solid: 'bg-orange-500', ring: 'ring-orange-400', text: 'text-orange-400' },
  lime: { badge: 'bg-lime-500/15 text-lime-300 ring-1 ring-inset ring-lime-500/30 light:bg-lime-500/10 light:text-lime-700 light:ring-lime-500/40', solid: 'bg-lime-500', ring: 'ring-lime-400', text: 'text-lime-400' },
  pink: { badge: 'bg-pink-500/15 text-pink-300 ring-1 ring-inset ring-pink-500/30 light:bg-pink-500/10 light:text-pink-700 light:ring-pink-500/40', solid: 'bg-pink-500', ring: 'ring-pink-400', text: 'text-pink-400' },
  blue: { badge: 'bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/30 light:bg-blue-500/10 light:text-blue-700 light:ring-blue-500/40', solid: 'bg-blue-500', ring: 'ring-blue-400', text: 'text-blue-400' },
  slate: { badge: 'bg-slate-500/15 text-slate-300 ring-1 ring-inset ring-slate-500/30 light:bg-slate-500/10 light:text-slate-700 light:ring-slate-500/40', solid: 'bg-slate-500', ring: 'ring-slate-400', text: 'text-slate-400' },
  red: { badge: 'bg-red-500/15 text-red-300 ring-1 ring-inset ring-red-500/30 light:bg-red-500/10 light:text-red-700 light:ring-red-500/40', solid: 'bg-red-500', ring: 'ring-red-400', text: 'text-red-400' },
  green: { badge: 'bg-green-500/15 text-green-300 ring-1 ring-inset ring-green-500/30 light:bg-green-500/10 light:text-green-700 light:ring-green-500/40', solid: 'bg-green-500', ring: 'ring-green-400', text: 'text-green-400' },
  purple: { badge: 'bg-purple-500/15 text-purple-300 ring-1 ring-inset ring-purple-500/30 light:bg-purple-500/10 light:text-purple-700 light:ring-purple-500/40', solid: 'bg-purple-500', ring: 'ring-purple-400', text: 'text-purple-400' },
  teal: { badge: 'bg-teal-500/15 text-teal-300 ring-1 ring-inset ring-teal-500/30 light:bg-teal-500/10 light:text-teal-700 light:ring-teal-500/40', solid: 'bg-teal-500', ring: 'ring-teal-400', text: 'text-teal-400' },
  yellow: { badge: 'bg-yellow-500/15 text-yellow-300 ring-1 ring-inset ring-yellow-500/30 light:bg-yellow-500/10 light:text-yellow-800 light:ring-yellow-500/40', solid: 'bg-yellow-500', ring: 'ring-yellow-400', text: 'text-yellow-400' },
  brand: { badge: 'bg-brand-500/15 text-brand-300 ring-1 ring-inset ring-brand-500/30 light:bg-brand-500/10 light:text-brand-800 light:ring-brand-500/40', solid: 'bg-brand-600', ring: 'ring-brand-400', text: 'text-brand-400' },
}

export function pmColor(pmName) {
  return PMS.find((p) => p.name === pmName)?.color ?? 'slate'
}

export function journeyColor(journeyName) {
  return JOURNEYS.find((j) => j.name === journeyName)?.color ?? 'slate'
}

export function statusColor(statusName) {
  return STATUSES.find((s) => s.name === statusName)?.color ?? 'slate'
}

export function coreValueColor(coreValueName) {
  return CORE_VALUES.find((c) => c.name === coreValueName)?.color ?? 'slate'
}

export function healthColor(healthName) {
  return HEALTH.find((h) => h.name === healthName)?.color ?? 'slate'
}

export function bucketForMonth(startMonth, view) {
  if (view === 'Month') return MONTHS[startMonth]
  if (view === 'Quarter') return `Q${Math.floor(startMonth / 3) + 1}`
  return startMonth < 6 ? 'H1' : 'H2'
}

// Orders the cards inside one time bucket: priority 1 first, then 2, 3...
// Initiatives without a priority go last, alphabetically.
export function sortByPriority(cards) {
  return [...cards].sort((a, b) => {
    const pa = a.priority ?? Infinity
    const pb = b.priority ?? Infinity
    if (pa !== pb) return pa - pb
    return a.title.localeCompare(b.title)
  })
}

export function firstMonthOfBucket(bucket, view) {
  if (view === 'Month') return MONTHS.indexOf(bucket)
  if (view === 'Quarter') return (Number(bucket[1]) - 1) * 3
  return bucket === 'H1' ? 0 : 6
}

// Initiatives without an explicit end month span three months (one quarter's
// worth) from their start, capped at December.
export function initiativeEndMonth(initiative) {
  const end = initiative.endMonth ?? initiative.startMonth + 2
  return Math.min(11, Math.max(initiative.startMonth, end))
}

// Human-readable names for fields shown in change history.
export const FIELD_LABELS = {
  title: 'Title',
  description: 'Description',
  pm: 'PM',
  journey: 'Journey',
  coreValue: 'Core value',
  status: 'Status',
  health: 'Health',
  progress: 'Progress',
  impact: 'Impact',
  tags: 'Tags',
  startMonth: 'Start',
  endMonth: 'End',
  year: 'Year',
  priority: 'Priority',
  statusNote: 'Latest update',
  milestones: 'Milestones',
  goals: 'Goals',
  reach: 'Reach',
  impactScore: 'Impact score',
  confidence: 'Confidence',
  effort: 'Effort',
  blockedBy: 'Blocked by',
  trackerLink: 'Ticket link',
  confluenceLink: 'Confluence link',
  archived: 'Archived',
}

// ─── Prioritization (RICE) ─────────────────────────────────────────────────
// Reach × Impact × Confidence ÷ Effort. Null until all four are filled in.
export const RICE_IMPACT = [
  { value: 3, label: 'Massive (3)' },
  { value: 2, label: 'High (2)' },
  { value: 1, label: 'Medium (1)' },
  { value: 0.5, label: 'Low (0.5)' },
  { value: 0.25, label: 'Minimal (0.25)' },
]
export const RICE_CONFIDENCE = [
  { value: 100, label: 'High (100%)' },
  { value: 80, label: 'Medium (80%)' },
  { value: 50, label: 'Low (50%)' },
]

export function riceScore(i) {
  const { reach, impactScore, confidence, effort } = i
  if (![reach, impactScore, confidence, effort].every((v) => typeof v === 'number' && v > 0)) return null
  return Math.round((reach * impactScore * (confidence / 100)) / effort)
}

// ─── Freshness ─────────────────────────────────────────────────────────────
export const STALE_DAYS = 14

// When the initiative was last given a status update (or, failing that,
// edited at all). Null when unknown (e.g. local demo data).
export function lastUpdatedAt(i) {
  const t = i.statusNoteUpdatedAt ? Date.parse(i.statusNoteUpdatedAt) : i.updatedAt
  return Number.isFinite(t) ? t : null
}

// Live work doesn't need updates; everything else should get one at least
// every STALE_DAYS days.
export function isStale(i, now = Date.now()) {
  if (i.archived || i.status === 'Live') return false
  const t = lastUpdatedAt(i)
  return t != null && now - t > STALE_DAYS * 86400000
}

export function daysSince(t, now = Date.now()) {
  return Math.floor((now - t) / 86400000)
}
