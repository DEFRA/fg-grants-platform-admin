// Fails CI on critical advisories, like `npm audit --audit-level=critical`,
// except one whose fixed releases are all newer than the repo's npm
// min-release-age. npm will not install those yet, so the advisory is only
// reported until its fix is old enough to install.
import { execFileSync } from 'node:child_process'

const DAY_MS = 24 * 60 * 60 * 1000

const npm = (args) => {
  try {
    return execFileSync('npm', args, { encoding: 'utf8' })
  } catch (error) {
    // npm audit exits non-zero when it finds anything; its output is still JSON.
    if (error.stdout) return error.stdout
    throw error
  }
}

const npmJson = (args) => JSON.parse(npm([...args, '--json']) || 'null')

// "undefined" or blank when the repo sets no rule: nothing is deferred.
const minReleaseAgeDays =
  Number(npm(['config', 'get', 'min-release-age']).trim()) || 0

const asList = (value) => (Array.isArray(value) ? value : [value])

const isRelease = (version) => /^\d+\.\d+\.\d+$/.test(version)

/** When the first release outside the vulnerable range came out, if any. */
const firstFixPublished = (name, range) => {
  const published = npmJson(['view', name, 'time', '--min-release-age=0'])
  const vulnerable = new Set(
    asList(
      npmJson(['view', `${name}@${range}`, 'version', '--min-release-age=0'])
    )
  )
  const firstVulnerable = Math.min(
    ...[...vulnerable].map((version) => Date.parse(published[version]))
  )
  const fixes = Object.keys(published)
    .filter((version) => isRelease(version) && !vulnerable.has(version))
    .map((version) => Date.parse(published[version]))
    .filter((time) => time > firstVulnerable)

  return fixes.length > 0 ? new Date(Math.min(...fixes)) : null
}

const isDeferred = ({ name, range }, cutoff) => {
  const fixed = firstFixPublished(name, range)
  return fixed !== null && fixed > cutoff
}

const audit = npmJson(['audit'])
const critical = Object.values(audit.vulnerabilities ?? {}).filter(
  ({ severity }) => severity === 'critical'
)
const cutoff = new Date(Date.now() - minReleaseAgeDays * DAY_MS)
const deferred = critical.filter((vulnerability) =>
  isDeferred(vulnerability, cutoff)
)
const blocking = critical.filter(
  (vulnerability) => !deferred.includes(vulnerability)
)

for (const { name, range } of deferred) {
  console.warn(
    `Deferred: ${name} ${range} is critical, but its fix is under the ${minReleaseAgeDays}-day min-release-age. Update it once npm will install the fix.`
  )
}
for (const { name, range } of blocking) {
  console.error(`Critical: ${name} ${range}. Run npm audit for details.`)
}

if (blocking.length > 0) {
  process.exitCode = 1
} else {
  console.log(
    `No critical advisories with an installable fix (${deferred.length} deferred).`
  )
}
