// Run from the npm project root in a disposable checkout of main.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')

function run(command, args, allowFindings = false) {
  try {
    return execFileSync(command, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  } catch (error) {
    if (allowFindings && error.status === 1) return error.stdout
    throw error
  }
}

function audit() {
  const report = JSON.parse(run('npm', ['audit', '--package-lock-only', '--ignore-scripts', '--json'], true))
  assert(!report.error && report.auditReportVersion === 2 && report.vulnerabilities, 'Incomplete npm audit')
  const ids = new Set()
  for (const [name, item] of Object.entries(report.vulnerabilities)) {
    for (const advisory of item.via) {
      if (typeof advisory === 'object') ids.add(name + ' ' + (advisory.url || advisory.source))
    }
  }
  assert(ids.size || report.metadata.vulnerabilities.total === 0, 'Unrecognized npm audit findings')
  return { ids, findings: report.vulnerabilities }
}

function unlock(lock, findings) {
  const removed = []
  for (const item of Object.values(findings)) {
    if (item.fixAvailable !== true) continue
    for (const key of item.nodes) {
      if (!key.startsWith('node_modules/') || !key.endsWith('/' + item.name)) continue
      const entry = lock.packages[key]
      if (!entry?.resolved?.startsWith('https://registry.npmjs.org/') || entry.link) continue
      delete lock.packages[key]
      removed.push(key)
    }
  }
  return removed
}

function validate(before, after, oldLock, newLock) {
  assert(after.size < before.size && [...after].every(id => before.has(id)),
    'No safe reduction in advisories. Review parent ranges and overrides manually.')
  assert.equal(oldLock.lockfileVersion, newLock.lockfileVersion)
  for (const [key, old] of Object.entries(oldLock.packages)) {
    const next = newLock.packages[key]
    if (!key || !key.includes('node_modules/')) {
      assert.deepEqual(next, old, 'Workspace metadata changed')
    } else if (next && old.version !== next.version) {
      const parse = v => {
        assert(/^\d+\.\d+\.\d+$/.test(v), 'Nonstandard version requires review')
        return v.split('.').map(Number)
      }
      const [a, b, c] = parse(old.version)
      const [x, y, z] = parse(next.version)
      assert(a === x && (a !== 0 || b === y) && (y > b || (y === b && z >= c)),
        'Major change, pre-1.0 minor change or downgrade requires review: ' + key)
    }
  }
}

function main() {
  const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, RUNNER_TEMP } = process.env
  assert(GITHUB_OUTPUT && GITHUB_STEP_SUMMARY && RUNNER_TEMP)
  const log = text => fs.appendFileSync(GITHUB_STEP_SUMMARY, text + '\n\n')
  const lock = () => JSON.parse(fs.readFileSync('package-lock.json', 'utf8'))
  const { ids: before } = audit()
  if (!before.size) return log('No npm advisories found. No patch needed.')
  const oldLock = lock()
  log('Initial npm advisories — ' + before.size)
  // An exit status of 1 can also mean that some advisories remain.
  const result = JSON.parse(run('npm', ['audit', 'fix', '--package-lock-only', '--ignore-scripts', '--json'], true))
  assert(!result.error && result.audit, 'npm could not resolve the dependency tree')
  let { ids: after, findings } = audit()
  if (after.size) {
    // npm audit fix sometimes leaves a compatible parent locked to an old child.
    // Re-resolve only reported paths, keeping manifest ranges and overrides intact.
    const candidate = lock()
    const removed = unlock(candidate, findings)
    if (removed.length) {
      log('Re-resolving ' + removed.length + ' affected package entries within existing constraints.')
      fs.writeFileSync('package-lock.json', JSON.stringify(candidate, null, 2) + '\n')
      run('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'])
      after = audit().ids
    }
  }
  // npm may infer a project name from the runner's checkout directory.
  const updated = lock()
  if (!JSON.parse(fs.readFileSync('package.json', 'utf8')).name) {
    updated.name = oldLock.name
    updated.packages[''].name = oldLock.packages[''].name
    fs.writeFileSync('package-lock.json', JSON.stringify(updated, null, 2) + '\n')
  }
  log('Remaining npm advisories — ' + after.size)
  if (after.size) log('Review the remaining dependencies with npm audit and npm explain before merging.')
  validate(before, after, oldLock, lock())
  run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'])
  const patch = run('git', ['diff', '--no-ext-diff', '--', 'package-lock.json'])
  assert(patch, 'No lockfile changes')
  fs.writeFileSync(path.join(RUNNER_TEMP, 'npm-security.patch'), patch)
  fs.appendFileSync(GITHUB_OUTPUT, 'patch=true\n')
  log('Apply the patch on a review branch. Check for overlapping Dependabot pull requests and require Code Quality before merging.')
}

if (require.main === module) main()
module.exports = { validate, unlock }
