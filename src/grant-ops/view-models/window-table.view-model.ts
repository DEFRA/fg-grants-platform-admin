import type { GrantWindowView } from '../repositories/grant-settings.repository.ts'
import { toAddWindowHref } from './window-form.view-model.ts'
import { formatUkDateTime } from './window-time.view-model.ts'

const statusLabels: Record<GrantWindowView['status'], string> = {
  upcoming: 'Upcoming',
  open: 'Open',
  ended: 'Ended'
}

const statusColours: Record<GrantWindowView['status'], string> = {
  upcoming: 'blue',
  open: 'green',
  ended: 'grey'
}

export interface WindowRow {
  name: string
  opens: string
  closes: string
  status: string
  statusColour: string
}

export interface WindowsSection {
  rows: WindowRow[]
  addHref: string
}

/** The windows GAS lists, earliest first, with times in UK time. */
export const toWindowsSection = (
  code: string,
  windows: GrantWindowView[]
): WindowsSection => ({
  rows: windows.map(({ name, opensAt, closesAt, status }) => ({
    name,
    opens: formatUkDateTime(opensAt),
    closes: formatUkDateTime(closesAt),
    status: statusLabels[status],
    statusColour: statusColours[status]
  })),
  addHref: toAddWindowHref(code)
})
