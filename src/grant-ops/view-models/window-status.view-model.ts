import type { GrantWindowView } from '../repositories/grant-settings.repository.ts'

export const statusLabels: Record<GrantWindowView['status'], string> = {
  upcoming: 'Upcoming',
  open: 'Open',
  ended: 'Ended'
}

export const statusColours: Record<GrantWindowView['status'], string> = {
  upcoming: 'blue',
  open: 'green',
  ended: 'grey'
}
