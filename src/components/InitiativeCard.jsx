import { BookOpen, Clock, Link2, Lock, Target } from 'lucide-react'
import { useState } from 'react'
import { COLOR_CLASSES, STALE_DAYS, coreValueColor, isStale, journeyColor, pmColor, statusColor } from '../data/constants'

const HEALTH_BORDER = {
  Green: 'border-l-green-500',
  Yellow: 'border-l-yellow-500',
  Red: 'border-l-red-500',
}

const LIGHTS = [
  { name: 'Red', on: 'bg-red-500 shadow-[0_0_6px_1px] shadow-red-500/70' },
  { name: 'Yellow', on: 'bg-yellow-400 shadow-[0_0_6px_1px] shadow-yellow-400/70' },
  { name: 'Green', on: 'bg-green-500 shadow-[0_0_6px_1px] shadow-green-500/70' },
]

// A small traffic light: the lamp matching the initiative's health is lit,
// the others are dimmed. All three are dim when no health is set.
function StopLight({ health }) {
  return (
    <div
      role="img"
      aria-label={health ? `Health: ${health}` : 'Health: not set'}
      className="flex shrink-0 flex-col items-center gap-[3px] rounded-md bg-slate-950 px-[3px] py-1 ring-1 ring-slate-700 light:bg-slate-800 light:ring-slate-600"
    >
      {LIGHTS.map((light) => (
        <span
          key={light.name}
          className={`h-2 w-2 rounded-full ${health === light.name ? light.on : 'bg-slate-700 light:bg-slate-600'}`}
        />
      ))}
    </div>
  )
}

export default function InitiativeCard({
  initiative,
  onClick,
  onDragStart,
  onDropOnCard,
  blockers = [],
  showJourney = true,
}) {
  const [dropTarget, setDropTarget] = useState(false)
  const pmC = COLOR_CLASSES[pmColor(initiative.pm)]
  const journeyC = COLOR_CLASSES[journeyColor(initiative.journey)]
  const statusC = COLOR_CLASSES[statusColor(initiative.status)]
  const coreValueC = initiative.coreValue ? COLOR_CLASSES[coreValueColor(initiative.coreValue)] : null
  const healthBorder = HEALTH_BORDER[initiative.health] ?? 'border-l-slate-700 light:border-l-slate-300'
  const hasLinks = initiative.trackerLink || initiative.confluenceLink

  return (
    <div
      draggable={!!onDragStart}
      onDragStart={onDragStart ? (e) => onDragStart(e, initiative.id) : undefined}
      // Dropping another card here ranks it directly above this one.
      onDragOver={onDropOnCard ? (e) => {
        e.preventDefault()
        e.stopPropagation()
        setDropTarget(true)
      } : undefined}
      onDragLeave={() => setDropTarget(false)}
      onDrop={onDropOnCard ? (e) => {
        e.preventDefault()
        e.stopPropagation()
        setDropTarget(false)
        const id = e.dataTransfer.getData('text/initiative-id')
        if (id) onDropOnCard(id, initiative.id)
      } : undefined}
      onClick={() => onClick(initiative)}
      title={initiative.health ? `Health: ${initiative.health}` : undefined}
      className={`group relative ${onDragStart ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} rounded-2xl border border-l-4 border-slate-800 bg-slate-900/70 p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-500/50 hover:shadow-lg hover:shadow-brand-600/10 light:border-slate-200 light:bg-white light:hover:border-brand-500/60 ${healthBorder}`}
    >
      {dropTarget && (
        <div className="pointer-events-none absolute -top-1.5 left-2 right-2 h-1 rounded-full bg-brand-400" />
      )}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          {initiative.priority != null && (
            <span
              title={`Priority ${initiative.priority}`}
              className="mt-px flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-brand-600 px-1 text-[11px] font-bold tabular-nums text-white"
            >
              {initiative.priority}
            </span>
          )}
          <h4 className="text-sm font-semibold leading-snug text-slate-100 light:text-slate-900">
            {initiative.title}
          </h4>
        </div>
        <div className="flex shrink-0 items-start gap-2">
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusC.badge}`}
          >
            {initiative.status}
          </span>
          <StopLight health={initiative.health} />
        </div>
      </div>

      <p className="mt-1.5 line-clamp-2 text-xs text-slate-400 light:text-slate-500">
        {initiative.description}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span
          className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${pmC.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${pmC.solid}`} />
          {initiative.pm}
        </span>
        {showJourney && (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${journeyC.badge}`}>
            {initiative.journey}
          </span>
        )}
        {isStale(initiative) && (
          <span
            title={`No status update in over ${STALE_DAYS} days`}
            className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300 ring-1 ring-inset ring-amber-500/30 light:bg-amber-500/10 light:text-amber-800"
          >
            <Clock size={10} />
            Update needed
          </span>
        )}
        {blockers.length > 0 && (
          <span
            title={`Blocked by: ${blockers.map((b) => b.title).join(', ')}`}
            className="flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-300 ring-1 ring-inset ring-red-500/30 light:bg-red-500/10 light:text-red-700"
          >
            <Lock size={10} />
            Blocked by {blockers.length}
          </span>
        )}
        {coreValueC && (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${coreValueC.badge}`}>
            {initiative.coreValue}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400 light:text-slate-500">
        <Target size={12} className="text-slate-500" />
        {initiative.impact}
      </div>

      <div className="mt-2.5">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800 light:bg-slate-200">
          <div
            className={`h-full rounded-full ${statusC.solid} transition-all`}
            style={{ width: `${initiative.progress}%` }}
          />
        </div>
        <div className="mt-1 text-right text-[10px] text-slate-500">{initiative.progress}%</div>
      </div>

      {hasLinks && (
        <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-slate-800 pt-2.5 light:border-slate-200">
          {initiative.trackerLink && (
            <a
              href={initiative.trackerLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-brand-400 light:text-slate-500 light:hover:text-brand-700"
            >
              <Link2 size={12} />
              Ticket
            </a>
          )}
          {initiative.confluenceLink && (
            <a
              href={initiative.confluenceLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-brand-400 light:text-slate-500 light:hover:text-brand-700"
            >
              <BookOpen size={12} />
              Docs
            </a>
          )}
        </div>
      )}
    </div>
  )
}
