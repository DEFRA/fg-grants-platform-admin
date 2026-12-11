import type { Banner, BannerField } from '../use-cases/get-claims.use-case.ts'

export interface HeaderField {
  label?: string
  text: string
}

export interface Header {
  title: string
  summary: HeaderField[]
}

/**
 * The header, as configured. Which fields appear, their labels and their order
 * are the grant definition's to decide, so nothing here names one - a grant
 * that adds a field to its banner shows it without a change to this app.
 */
const toHeaderField = (field: BannerField): HeaderField => ({
  label: field.label,
  text: String(field.text)
})

const toTitle = (title: BannerField | undefined) =>
  title ? String(title.text) : ''

export const toHeader = (banner: Banner): Header => ({
  title: toTitle(banner.title),
  summary: Object.values(banner.summary ?? {}).map(toHeaderField)
})
