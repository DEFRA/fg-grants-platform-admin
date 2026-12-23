import type { GrantWindowView } from '../repositories/grant-settings.repository.ts'
import { toAddWindowHref } from './window-form.view-model.ts'
import { toRemoveWindowHref } from './remove-window.view-model.ts'
import { statusColours, statusLabels } from './window-status.view-model.ts'
import { formatUkDateTime } from './window-time.view-model.ts'

export interface WindowRow {
  name: string
  opens: string
  closes: string
  status: string
  statusColour: string
  removeHref: string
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
  rows: windows.map(({ id, name, opensAt, closesAt, status }) => ({
    name,
    opens: formatUkDateTime(opensAt),
    closes: formatUkDateTime(closesAt),
    status: statusLabels[status],
    statusColour: statusColours[status],
    removeHref: toRemoveWindowHref(code, id)
  })),
  addHref: toAddWindowHref(code)
})
