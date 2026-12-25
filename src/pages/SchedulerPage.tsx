// ---------------------------------------------------------------------------
// FrostDeck  -  Scheduler Page (Enhanced)
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus,
  Clock,
  Pencil,
  Trash2,
  Play,
  Copy,
  CalendarDays,
  List,
  ChevronLeft,
  ChevronRight,
  History,
} from 'lucide-react'
import {
  pageTransition,
  listItemVariants,
} from '@/design-system/animations'
import {
  GlassPanel,
  Button,
  Input,
  Badge,
  Switch,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from '@/components/ui'
import {
  useScheduleStore,
  cronToHuman,
  type ScheduledTask,
} from '@/stores/scheduleStore'
import { useUIStore } from '@/stores/uiStore'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DAYS_OF_WEEK = [
  { value: '1', label: 'Mon', full: 'Monday' },
  { value: '2', label: 'Tue', full: 'Tuesday' },
  { value: '3', label: 'Wed', full: 'Wednesday' },
  { value: '4', label: 'Thu', full: 'Thursday' },
  { value: '5', label: 'Fri', full: 'Friday' },
  { value: '6', label: 'Sat', full: 'Saturday' },
  { value: '0', label: 'Sun', full: 'Sunday' },
] as const

const PRESETS = [
  { label: 'Every hour', cron: '0 * * * *' },
  { label: 'Daily at 9am', cron: '0 9 * * *' },
  { label: 'Weekdays at 8am', cron: '0 8 * * 1-5' },
  { label: 'Every Monday at 9am', cron: '0 9 * * 1' },
  { label: 'First of month', cron: '0 0 1 * *' },
  { label: 'Every 30 minutes', cron: '*/30 * * * *' },
  { label: 'Every 6 hours', cron: '0 */6 * * *' },
  { label: 'Weekdays at 6pm', cron: '0 18 * * 1-5' },
] as const

type FrequencyType = 'minute' | 'hour' | 'day' | 'week' | 'month'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildCronFromVisual(
  frequency: FrequencyType,
  minute: string,
  hour: string,
  selectedDays: string[],
  dayOfMonth: string,
): string {
  switch (frequency) {
    case 'minute':
      return '* * * * *'
    case 'hour':
      return `${minute} * * * *`
    case 'day':
      return `${minute} ${hour} * * *`
    case 'week': {
      const days = selectedDays.length > 0 ? selectedDays.join(',') : '*'
      return `${minute} ${hour} * * ${days}`
    }
    case 'month':
      return `${minute} ${hour} ${dayOfMonth} * *`
    default:
      return '0 9 * * *'
  }
}

function parseCronToVisual(cron: string): {
  frequency: FrequencyType
  minute: string
  hour: string
  selectedDays: string[]
  dayOfMonth: string
} {
  const parts = cron.trim().split(/\s+/)
  if (parts.length !== 5) {
    return { frequency: 'day', minute: '0', hour: '9', selectedDays: [], dayOfMonth: '1' }
  }

  const [min, hr, dom, , dow] = parts

  if (min === '*' && hr === '*') {
    return { frequency: 'minute', minute: '0', hour: '0', selectedDays: [], dayOfMonth: '1' }
  }

  if (hr === '*' && min !== '*') {
    return { frequency: 'hour', minute: min.replace('*/', ''), hour: '0', selectedDays: [], dayOfMonth: '1' }
  }

  if (dow !== '*' && dom === '*') {
    const days = dow.includes('-')
      ? expandDayRange(dow)
      : dow.split(',')
    return { frequency: 'week', minute: min, hour: hr, selectedDays: days, dayOfMonth: '1' }
  }

  if (dom !== '*') {
    return { frequency: 'month', minute: min, hour: hr, selectedDays: [], dayOfMonth: dom }
  }

  return { frequency: 'day', minute: min, hour: hr, selectedDays: [], dayOfMonth: '1' }
}

function expandDayRange(range: string): string[] {
  const parts = range.split('-')
  if (parts.length !== 2) return range.split(',')
  const start = parseInt(parts[0], 10)
  const end = parseInt(parts[1], 10)
  const result: string[] = []
  for (let i = start; i <= end; i++) {
    result.push(String(i))
  }
  return result
}

function getRelativeTime(iso: string | undefined): string {
  if (!iso) return '--'
  const diff = Date.now() - new Date(iso).getTime()
  const absDiff = Math.abs(diff)
  const isFuture = diff < 0
  const minutes = Math.floor(absDiff / 60_000)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  let label: string
  if (minutes < 1) label = 'just now'
  else if (minutes < 60) label = `${minutes}m`
  else if (hours < 24) label = `${hours}h`
  else label = `${days}d`

  if (minutes < 1) return label
  return isFuture ? `in ${label}` : `${label} ago`
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay()
}

// ---------------------------------------------------------------------------
// Visual Cron Builder
// ---------------------------------------------------------------------------

interface CronBuilderProps {
  cronExpression: string
  onCronChange: (cron: string) => void
}

function CronBuilder({ cronExpression, onCronChange }: CronBuilderProps) {
  const parsed = parseCronToVisual(cronExpression)
  const [frequency, setFrequency] = useState<FrequencyType>(parsed.frequency)
  const [minute, setMinute] = useState(parsed.minute)
  const [hour, setHour] = useState(parsed.hour)
  const [selectedDays, setSelectedDays] = useState<string[]>(parsed.selectedDays)
  const [dayOfMonth, setDayOfMonth] = useState(parsed.dayOfMonth)
  const [useManual, setUseManual] = useState(false)

  const updateCron = useCallback((
    freq: FrequencyType,
    min: string,
    hr: string,
    days: string[],
    dom: string,
  ) => {
    onCronChange(buildCronFromVisual(freq, min, hr, days, dom))
  }, [onCronChange])

  const handleFrequencyChange = (f: FrequencyType) => {
    setFrequency(f)
    updateCron(f, minute, hour, selectedDays, dayOfMonth)
  }

  const handleMinuteChange = (m: string) => {
    setMinute(m)
    updateCron(frequency, m, hour, selectedDays, dayOfMonth)
  }

  const handleHourChange = (h: string) => {
    setHour(h)
    updateCron(frequency, minute, h, selectedDays, dayOfMonth)
  }

  const handleDayToggle = (day: string) => {
    const next = selectedDays.includes(day)
      ? selectedDays.filter((d) => d !== day)
      : [...selectedDays, day]
    setSelectedDays(next)
    updateCron(frequency, minute, hour, next, dayOfMonth)
  }

  const handleDayOfMonthChange = (d: string) => {
    setDayOfMonth(d)
    updateCron(frequency, minute, hour, selectedDays, d)
  }

  const handlePreset = (cron: string) => {
    const p = parseCronToVisual(cron)
    setFrequency(p.frequency)
    setMinute(p.minute)
    setHour(p.hour)
    setSelectedDays(p.selectedDays)
    setDayOfMonth(p.dayOfMonth)
    onCronChange(cron)
  }

  const humanReadable = cronToHuman(cronExpression)

  if (useManual) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label className="text-note font-medium text-text-2">
            Cron expression
          </label>
          <button
            onClick={() => setUseManual(false)}
            className="text-small text-accent hover:underline"
          >
            Switch to visual builder
          </button>
        </div>
        <Input
          placeholder="0 9 * * *"
          value={cronExpression}
          onChange={(e) => onCronChange(e.target.value)}
          className="font-mono"
        />
        <div className="flex items-center gap-2 mt-0.5">
          <Clock className="h-3 w-3 text-text-3" />
          <span className="text-small text-accent">
            {humanReadable}
          </span>
        </div>
        <p className="text-small text-text-3">
          Format: minute hour day-of-month month day-of-week
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <label className="text-note font-medium text-text-2">
          Schedule
        </label>
        <button
          onClick={() => setUseManual(true)}
          className="text-small text-accent hover:underline"
        >
          Edit cron manually
        </button>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => (
          <button
            key={preset.cron}
            onClick={() => handlePreset(preset.cron)}
            className={`text-small px-2 py-1 rounded-small border transition-colors ${
              cronExpression === preset.cron
                ? 'bg-clear border-control text-accent'
                : 'bg-hover border-edge text-text-3 hover:border-control hover:text-text-2'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Frequency selector */}
      <div className="flex flex-col gap-1.5">
        <span className="text-small text-text-3">Frequency</span>
        <Select value={frequency} onValueChange={(v) => handleFrequencyChange(v as FrequencyType)}>
          <SelectTrigger className="h-8 text-note">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="minute">Every minute</SelectItem>
            <SelectItem value="hour">Every hour</SelectItem>
            <SelectItem value="day">Every day</SelectItem>
            <SelectItem value="week">Every week</SelectItem>
            <SelectItem value="month">Every month</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Day of week checkboxes (when weekly) */}
      {frequency === 'week' && (
        <div className="flex flex-col gap-1.5">
          <span className="text-small text-text-3">Days of week</span>
          <div className="flex gap-1.5 flex-wrap">
            {DAYS_OF_WEEK.map((day) => (
              <button
                key={day.value}
                onClick={() => handleDayToggle(day.value)}
                className={`w-9 h-8 rounded-small text-small font-medium border transition-colors ${
                  selectedDays.includes(day.value)
                    ? 'bg-accent border-control text-on-accent'
                    : 'bg-hover border-edge text-text-3 hover:border-control'
                }`}
                title={day.full}
              >
                {day.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Day of month (when monthly) */}
      {frequency === 'month' && (
        <div className="flex flex-col gap-1.5">
          <span className="text-small text-text-3">Day of month</span>
          <Select value={dayOfMonth} onValueChange={handleDayOfMonthChange}>
            <SelectTrigger className="h-8 text-note w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 31 }, (_, i) => (
                <SelectItem key={i + 1} value={String(i + 1)}>
                  {i + 1}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Time pickers (when not every-minute) */}
      {frequency !== 'minute' && (
        <div className="flex items-center gap-3">
          {frequency !== 'hour' && (
            <div className="flex flex-col gap-1.5">
              <span className="text-small text-text-3">Hour</span>
              <Select value={hour} onValueChange={handleHourChange}>
                <SelectTrigger className="h-8 text-note w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 24 }, (_, i) => {
                    const period = i >= 12 ? 'PM' : 'AM'
                    const display = i === 0 ? 12 : i > 12 ? i - 12 : i
                    return (
                      <SelectItem key={i} value={String(i)}>
                        {display}:00 {period}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="text-small text-text-3">Minute</span>
            <Select value={minute} onValueChange={handleMinuteChange}>
              <SelectTrigger className="h-8 text-note w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 60 }, (_, i) => (
                  <SelectItem key={i} value={String(i)}>
                    :{String(i).padStart(2, '0')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Human-readable interpretation */}
      <div className="flex items-center gap-2 p-2 rounded-small bg-clear border border-control">
        <Clock className="h-3.5 w-3.5 text-accent shrink-0" />
        <span className="text-note text-accent">
          {humanReadable}
        </span>
      </div>

      {/* Raw cron display */}
      <div className="text-small text-text-3 font-mono">
        Cron: {cronExpression}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Calendar View
// ---------------------------------------------------------------------------

interface CalendarViewProps {
  tasks: ScheduledTask[]
  onSelectDate: (date: Date) => void
  selectedDate: Date | null
}

function CalendarView({ tasks, onSelectDate, selectedDate }: CalendarViewProps) {
  const [viewDate, setViewDate] = useState(new Date())
  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const daysInMonth = getDaysInMonth(year, month)
  const firstDay = getFirstDayOfMonth(year, month)

  const monthName = viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  const prevMonth = () => setViewDate(new Date(year, month - 1, 1))
  const nextMonth = () => setViewDate(new Date(year, month + 1, 1))

  // Determine which days have scheduled tasks using cron matching
  const daysWithTasks = useMemo(() => {
    const map: Record<number, { count: number; taskNames: string[] }> = {}
    const enabledTasks = tasks.filter((t) => t.enabled)

    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day)
      const dayOfWeek = date.getDay()
      const taskNames: string[] = []

      enabledTasks.forEach((task) => {
        const parts = task.cronExpression.trim().split(/\s+/)
        if (parts.length !== 5) return
        const [, , cronDom, cronMonth, cronDow] = parts

        // Check month
        if (cronMonth !== '*' && parseInt(cronMonth, 10) !== month + 1) return

        // Check day-of-month
        if (cronDom !== '*') {
          if (parseInt(cronDom, 10) !== day) return
        }

        // Check day-of-week
        if (cronDow !== '*') {
          const allowedDays = cronDow.includes('-')
            ? expandDayRange(cronDow)
            : cronDow.split(',')
          if (!allowedDays.includes(String(dayOfWeek))) return
        }

        taskNames.push(task.name)
      })

      if (taskNames.length > 0) {
        map[day] = { count: taskNames.length, taskNames }
      }
    }
    return map
  }, [tasks, year, month, daysInMonth])

  const today = new Date()
  const isToday = (day: number) =>
    today.getFullYear() === year && today.getMonth() === month && today.getDate() === day

  const isSelected = (day: number) =>
    selectedDate !== null &&
    selectedDate.getFullYear() === year &&
    selectedDate.getMonth() === month &&
    selectedDate.getDate() === day

  // Calendar grid: 7 columns (Sun-Sat), padded with empty cells
  const cells: (number | null)[] = []
  for (let i = 0; i < firstDay; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)

  return (
    <GlassPanel variant="tile" className="rounded-panel p-4">
      {/* Calendar header */}
      <div className="flex items-center justify-between mb-3">
        <Button variant="ghost" size="icon" onClick={prevMonth}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-note font-semibold text-text">
          {monthName}
        </span>
        <Button variant="ghost" size="icon" onClick={nextMonth}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 gap-0.5 mb-1">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div
            key={d}
            className="text-center text-small text-text-3 font-medium py-1"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((day, i) => {
          if (day === null) return <div key={`empty-${i}`} className="h-9" />

          const info = daysWithTasks[day]
          const hasItems = !!info

          return (
            <button
              key={day}
              onClick={() => onSelectDate(new Date(year, month, day))}
              className={`h-9 rounded-small flex flex-col items-center justify-center gap-0.5 transition-colors relative ${
                isSelected(day)
                  ? 'bg-clear border border-control'
                  : isToday(day)
                    ? 'bg-frost border border-edge'
                    : 'hover:bg-hover border border-transparent'
              }`}
              title={hasItems ? `${info.count} task(s): ${info.taskNames.join(', ')}` : undefined}
            >
              <span
                className={`text-small leading-none ${
                  isToday(day)
                    ? 'text-accent font-semibold'
                    : 'text-text-2'
                }`}
              >
                {day}
              </span>
              {hasItems && (
                <div className="flex gap-0.5">
                  {Array.from({ length: Math.min(info.count, 3) }, (_, j) => (
                    <span
                      key={j}
                      className="w-1 h-1 rounded-full bg-accent"
                    />
                  ))}
                  {info.count > 3 && (
                    <span className="text-small text-accent leading-none">
                      +{info.count - 3}
                    </span>
                  )}
                </div>
              )}
            </button>
          )
        })}
      </div>

      {/* Selected day detail */}
      {selectedDate && (
        <div className="mt-3 pt-3 border-t border-line">
          <h4 className="text-small font-semibold text-text-2 mb-2">
            {selectedDate.toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </h4>
          {(() => {
            const day = selectedDate.getDate()
            const info = daysWithTasks[day]
            if (!info) {
              return (
                <p className="text-small text-text-3">
                  No scheduled tasks for this day
                </p>
              )
            }
            return (
              <div className="flex flex-col gap-1">
                {info.taskNames.map((name, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 text-small text-text"
                  >
                    <Clock className="h-3 w-3 text-accent" />
                    {name}
                  </div>
                ))}
              </div>
            )
          })()}
        </div>
      )}
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Schedule History Entry
// ---------------------------------------------------------------------------

interface RunHistoryProps {
  task: ScheduledTask
}

function RunHistory({ task }: RunHistoryProps) {
  // Only real data: the task table stores lastRunAt / nextRunAt. It does NOT
  // store a per-run pass/fail or a run count, so we show neither (previously
  // both were fabricated with Math.random for the screenshot). Real execution
  // status lives in the History page (workflow_executions).
  return (
    <div className="flex items-center gap-3 text-small">
      {/* Last run — real timestamp, no invented status */}
      <div className="flex items-center gap-1.5">
        {task.lastRunAt ? (
          <>
            <History className="h-3 w-3 text-text-3" />
            <span className="text-text-3">
              Last run: {getRelativeTime(task.lastRunAt)}
            </span>
          </>
        ) : (
          <span className="text-text-3">Never run</span>
        )}
      </div>

      <span className="text-line">|</span>

      {/* Next run — real */}
      <span className="text-text-3">
        Next: {task.enabled ? getRelativeTime(task.nextRunAt) : 'Paused'}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Schedule Dialog (Add / Edit) - Enhanced
// ---------------------------------------------------------------------------

interface ScheduleDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  task?: ScheduledTask | null
}

function ScheduleDialog({ open, onOpenChange, task }: ScheduleDialogProps) {
  const addTask = useScheduleStore((s) => s.addTask)
  const updateTask = useScheduleStore((s) => s.updateTask)

  const [name, setName] = useState(task?.name ?? '')
  const [cronExpression, setCronExpression] = useState(task?.cronExpression ?? '0 9 * * *')
  const [tileId, setTileId] = useState(task?.tileId ?? '')
  const [workflowId, setWorkflowId] = useState(task?.workflowId ?? '')
  const [linkType, setLinkType] = useState<'tile' | 'workflow'>(
    task?.workflowId ? 'workflow' : 'tile',
  )

  // Fetch available tiles and workflows for the dropdowns
  const [availableTiles, setAvailableTiles] = useState<{ id: string; name: string }[]>([])
  const [availableWorkflows, setAvailableWorkflows] = useState<{ id: string; name: string }[]>([])

  useEffect(() => {
    if (!open) return
    // Load tiles
    window.api?.tiles?.getAll?.()
      .then((data: unknown) => {
        const allTiles: { id: string; name: string }[] = []
        if (data && typeof data === 'object') {
          for (const tiles of Object.values(data as Record<string, Array<{ id: string; name: string }>>)) {
            if (Array.isArray(tiles)) {
              tiles.forEach((t) => allTiles.push({ id: t.id, name: t.name || 'Untitled Tile' }))
            }
          }
        }
        setAvailableTiles(allTiles)
      })
      .catch(() => {})
    // Load workflows
    window.api?.workflows?.getAll?.()
      .then((data: unknown) => {
        if (Array.isArray(data)) {
          setAvailableWorkflows(
            data.map((w: { id: string; name?: string }) => ({
              id: w.id,
              name: w.name || 'Untitled Workflow',
            }))
          )
        }
      })
      .catch(() => {})
  }, [open])

  const isEdit = !!task

  const handleSave = () => {
    if (!name.trim() || !cronExpression.trim()) return

    const data = {
      name: name.trim(),
      cronExpression: cronExpression.trim(),
      tileId: linkType === 'tile' && tileId.trim() ? tileId.trim() : undefined,
      workflowId: linkType === 'workflow' && workflowId.trim() ? workflowId.trim() : undefined,
      enabled: task?.enabled ?? true,
    }

    if (isEdit) {
      updateTask(task.id, data)
    } else {
      addTask(data)
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit schedule' : 'New schedule'}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-4">
          <Input
            label="Name"
            placeholder="Daily backup"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          {/* Visual Cron Builder */}
          <CronBuilder
            cronExpression={cronExpression}
            onCronChange={setCronExpression}
          />

          <p className="text-small text-text-3">
            Times are in this computer's own time. A run is missed when FrostDeck is not running.
          </p>

          {/* Link to tile/workflow */}
          <div className="flex flex-col gap-1.5">
            <label className="text-note font-medium text-text-2">
              Link to
            </label>
            <Select value={linkType} onValueChange={(v) => setLinkType(v as 'tile' | 'workflow')}>
              <SelectTrigger className="h-8 text-note">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tile">Tile</SelectItem>
                <SelectItem value="workflow">Workflow</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {linkType === 'tile' ? (
            <div className="flex flex-col gap-1.5">
              <label className="text-note font-medium text-text-2">
                Select tile
              </label>
              {availableTiles.length > 0 ? (
                <Select value={tileId} onValueChange={setTileId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a tile..." />
                  </SelectTrigger>
                  <SelectContent>
                    {availableTiles.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-small text-text-3 py-2">
                  No tiles found. Create a tile on the Dashboard first.
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <label className="text-note font-medium text-text-2">
                Select workflow
              </label>
              {availableWorkflows.length > 0 ? (
                <Select value={workflowId} onValueChange={setWorkflowId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a workflow..." />
                  </SelectTrigger>
                  <SelectContent>
                    {availableWorkflows.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-small text-text-3 py-2">
                  No workflows found. Create a workflow first.
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">Cancel</Button>
          </DialogClose>
          <Button size="sm" onClick={handleSave} disabled={!name.trim() || !cronExpression.trim()}>
            {isEdit ? 'Save changes' : 'Create schedule'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Delete Dialog
// ---------------------------------------------------------------------------

function DeleteDialog({
  open,
  onOpenChange,
  onConfirm,
  name,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  name: string
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete schedule</DialogTitle>
        </DialogHeader>
        <p className="text-note text-text-2 py-2">
          Are you sure you want to delete{' '}
          <strong className="text-text">{name}</strong>?
          This action cannot be undone.
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">Cancel</Button>
          </DialogClose>
          <Button variant="danger-final" size="sm" onClick={onConfirm}>Delete</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Scheduler Page
// ---------------------------------------------------------------------------

export default function SchedulerPage() {
  const tasks = useScheduleStore((s) => s.tasks)
  const deleteTask = useScheduleStore((s) => s.deleteTask)
  const toggleEnabled = useScheduleStore((s) => s.toggleEnabled)
  const addTask = useScheduleStore((s) => s.addTask)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<ScheduledTask | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ScheduledTask | null>(null)
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list')
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)

  const handleEdit = (task: ScheduledTask) => {
    setEditingTask(task)
    setDialogOpen(true)
  }

  const handleAdd = () => {
    setEditingTask(null)
    setDialogOpen(true)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      deleteTask(deleteTarget.id)
      setDeleteTarget(null)
    }
  }

  const handleRunNow = (task: ScheduledTask) => {
    // Actually execute the task via the scheduler daemon (which runs the tile
    // or workflow AND records a real execution + lastRunAt). Previously this
    // only stamped lastRunAt and ran nothing.
    window.api.scheduler
      .runNow(task.id)
      .then((res) => {
        useUIStore.getState().addToast({
          title: res?.success ? `Ran "${task.name}"` : `Failed to run "${task.name}"`,
          variant: res?.success ? 'success' : 'error',
          duration: 2500,
        })
        // Refresh so the new lastRunAt shows immediately.
        void useScheduleStore.getState().reload()
      })
      .catch((err: unknown) => {
        useUIStore.getState().addToast({
          title: `Failed to run "${task.name}"`,
          description: err instanceof Error ? err.message : String(err),
          variant: 'error',
          duration: 3500,
        })
      })
  }

  const handleDuplicate = (task: ScheduledTask) => {
    addTask({
      name: `${task.name} (copy)`,
      cronExpression: task.cronExpression,
      tileId: task.tileId,
      workflowId: task.workflowId,
      enabled: false,
    })
  }

  // Summary stats
  const enabledCount = tasks.filter((t) => t.enabled).length
  const totalCount = tasks.length

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      {/* Header */}
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-hero">
            Scheduler
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            Schedule tiles and workflows to run automatically
            {totalCount > 0 && (
              <span className="ml-2 text-text-2">
        {enabledCount} active / {totalCount} total
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center rounded-small border border-edge overflow-hidden">
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 transition-colors ${
                viewMode === 'list'
                  ? 'bg-clear text-accent'
                  : 'text-text-3 hover:text-text-2'
              }`}
              title="List view"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`p-1.5 transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-clear text-accent'
                  : 'text-text-3 hover:text-text-2'
              }`}
              title="Calendar view"
            >
              <CalendarDays className="h-4 w-4" />
            </button>
          </div>

          <Button size="sm" onClick={handleAdd}>
            <Plus className="h-4 w-4" />
            New schedule
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-7 pb-6">
        <div>
          {viewMode === 'calendar' ? (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
              {/* Task list (left side) */}
              <div className="flex flex-col gap-2">
                {tasks.length > 0 ? (
                  <AnimatePresence>
                    {tasks.map((task) => (
                      <motion.div
                        key={task.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                      >
                        <TaskCard
                          task={task}
                          onToggle={() => toggleEnabled(task.id)}
                          onEdit={() => handleEdit(task)}
                          onDelete={() => setDeleteTarget(task)}
                          onRunNow={() => handleRunNow(task)}
                          onDuplicate={() => handleDuplicate(task)}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                ) : (
                  <EmptyState onAdd={handleAdd} />
                )}
              </div>

              {/* Calendar (right side) */}
              <CalendarView
                tasks={tasks}
                onSelectDate={setSelectedDate}
                selectedDate={selectedDate}
              />
            </div>
          ) : (
            <>
              {tasks.length > 0 ? (
                <motion.div initial="initial" animate="animate">
                  {tasks.map((task) => (
                    <motion.div key={task.id} variants={listItemVariants}>
                      <TaskCard
                        task={task}
                        onToggle={() => toggleEnabled(task.id)}
                        onEdit={() => handleEdit(task)}
                        onDelete={() => setDeleteTarget(task)}
                        onRunNow={() => handleRunNow(task)}
                        onDuplicate={() => handleDuplicate(task)}
                      />
                    </motion.div>
                  ))}
                </motion.div>
              ) : (
                <EmptyState onAdd={handleAdd} />
              )}
            </>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <ScheduleDialog
        // A new form each time, filled with what is being edited
        key={`${dialogOpen}-${editingTask?.id ?? 'new'}`}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open)
          if (!open) setEditingTask(null)
        }}
        task={editingTask}
      />
      <DeleteDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        onConfirm={handleDelete}
        name={deleteTarget?.name ?? ''}
      />
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// Task Card (extracted for reuse)
// ---------------------------------------------------------------------------

interface TaskCardProps {
  task: ScheduledTask
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
  onRunNow: () => void
  onDuplicate: () => void
}

function TaskCard({ task, onToggle, onEdit, onDelete, onRunNow, onDuplicate }: TaskCardProps) {
  return (
    <GlassPanel variant="tile" className="rounded-control p-4 mb-2">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="pt-0.5">
            <Switch
              checked={task.enabled}
              onCheckedChange={onToggle}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-note font-semibold ${
                  task.enabled
                    ? 'text-text'
                    : 'text-text-3'
                }`}
              >
                {task.name}
              </span>
              {task.tileId && <Badge variant="info">Tile</Badge>}
              {task.workflowId && <Badge>Workflow</Badge>}
              {!task.enabled && <Badge variant="default">Paused</Badge>}
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 mt-1">
              <Clock className="h-3 w-3 text-text-3" />
              <span className="text-small text-accent">
                {cronToHuman(task.cronExpression)}
              </span>
              <span className="text-small text-text-3 font-mono">
                ({task.cronExpression})
              </span>
            </div>

            {/* Schedule history */}
            <div className="mt-1.5">
              <RunHistory task={task} />
            </div>
          </div>
        </div>

        {/* Quick actions */}
        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onRunNow}
                  disabled={!task.enabled}
                  className="h-7 w-7"
                >
                  <Play className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Run now</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onDuplicate} className="h-7 w-7">
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Duplicate</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onEdit} className="h-7 w-7">
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Edit</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onDelete} className="h-7 w-7">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Delete</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Empty State
// ---------------------------------------------------------------------------

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <GlassPanel
      variant="tile"
      className="rounded-panel p-10 flex flex-col items-center justify-center text-center"
    >
      <Clock className="fr-icon mb-3 text-text-2" />
      <h3 className="text-body font-semibold text-text mb-1">
        No scheduled tasks
      </h3>
      <p className="text-note text-text-3 mb-4 max-w-sm">
        Create schedules to automatically run tiles and workflows at specific times. Use the visual builder or write cron expressions directly.
      </p>
      <Button size="sm" onClick={onAdd}>
        <Plus className="h-4 w-4" />
        New schedule
      </Button>
    </GlassPanel>
  )
}
