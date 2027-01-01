// Run trusted-main code only. Proposed branches supply JSON data, never executable code.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const PREFIX = 'automation/npm-security-fixes-',
  MARKER = '<!-- npm-security-repair-v2 -->'
// These APIs have installed-package and consumer regression tests in trusted Code Quality.
// A major proposal is not mergeable until that exact head passes those tests.
const MAJOR_CONTRACTS = new Map([
  ['glob', 9],
  ['path-scurry', 3],
  ['minimatch', 9],
  ['tar', 8],
  ['js-yaml', 4]
])
const REGRESSION_STEP = 'Audit npm dependencies and verify security compatibility'
let blocked = false
function run(command, args, cwd = process.cwd(), findings = false, env = process.env) {
  try {
    return execFileSync(command, args, {
      cwd,
      env,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe']
    })
  } catch (e) {
    if (findings && e.status === 1 && e.stdout) return e.stdout
    throw new Error(command + ' failed: ' + String(e.stderr || e.message).slice(-1200))
  }
}
const git = (...args) => run('git', args).trim()
function log(text) {
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n\n')
}
function tuple(v) {
  assert(/^\d+\.\d+\.\d+$/.test(v), 'Nonstandard version requires review: ' + v)
  return v.split('.').map(Number)
}
function compatible(a, b) {
  const [x, y, z] = tuple(a),
    [i, j, k] = tuple(b)
  return x === i && (x !== 0 || y === j) && (j > y || (j === y && k >= z))
}
function versionAllowed(name, before, after) {
  if (compatible(before, after)) return true
  const a = tuple(before),
    b = tuple(after)
  return MAJOR_CONTRACTS.has(name) && a[0] >= MAJOR_CONTRACTS.get(name) && b[0] > a[0]
}
function packageName(key) {
  return key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length)
}
function audit(cwd) {
  const r = JSON.parse(
    run('npm', ['audit', '--package-lock-only', '--ignore-scripts', '--json'], cwd, true)
  )
  assert(!r.error && r.auditReportVersion === 2 && r.vulnerabilities, 'Incomplete npm audit')
  const ids = new Set()
  for (const [name, item] of Object.entries(r.vulnerabilities))
    for (const a of item.via) if (typeof a === 'object') ids.add(name + ' ' + (a.url || a.source))
  assert(ids.size || r.metadata.vulnerabilities.total === 0, 'Unrecognized npm audit findings')
  return { ids, findings: r.vulnerabilities }
}
function unlock(lock, findings) {
  const removed = []
  for (const item of Object.values(findings))
    if (item.fixAvailable === true)
      for (const key of item.nodes) {
        const entry = lock.packages[key]
        if (
          key.startsWith('node_modules/') &&
          key.endsWith('/' + item.name) &&
          entry?.resolved?.startsWith('https://registry.npmjs.org/') &&
          !entry.link
        ) {
          delete lock.packages[key]
          removed.push(key)
        }
      }
  return removed
}
function validate(before, after, a, b) {
  assert(
    after.size < before.size && [...after].every((id) => before.has(id)),
    'No safe reduction in advisories; review remaining constraints'
  )
  assert.equal(a.lockfileVersion, b.lockfileVersion)
  for (const [key, old] of Object.entries(a.packages)) {
    const next = b.packages[key]
    if (!key) validateManifest(old, next)
    else if (!key.includes('node_modules/'))
      assert.deepEqual(next, old, 'Workspace metadata changed')
    else if (next && old.version !== next.version)
      assert(
        versionAllowed(packageName(key), old.version, next.version),
        'Uncovered breaking change or downgrade requires review: ' + key
      )
  }
  for (const [key, next] of Object.entries(b.packages)) {
    const old = a.packages[key]
    if (!key.includes('node_modules/') || JSON.stringify(old) === JSON.stringify(next)) continue
    if (next.link || !next.resolved?.startsWith('https://registry.npmjs.org/'))
      assert.deepEqual(next, old, 'Changed non-registry source: ' + key)
    else assert(next.integrity, 'Missing integrity: ' + key)
  }
}
const pinName = (k) => (k.startsWith('@') ? k.split('@').slice(0, 2).join('@') : k.split('@')[0])
function visitPins(object, visit, parent) {
  for (const [key, value] of Object.entries(object || {})) {
    const name = key === '.' ? parent : pinName(key)
    if (typeof value === 'string') visit(object, key, name, value)
    else if (value && typeof value === 'object') visitPins(value, visit, name)
  }
}
function updatePins(manifest, findings, lookup) {
  const changes = []
  visitPins(manifest.overrides, (obj, key, name, v) => {
    if (!findings[name] || !/^\d+\.\d+\.\d+$/.test(v)) return
    const versions = lookup(name, tuple(v)[0])
      .filter((n) => /^\d+\.\d+\.\d+$/.test(n) && compatible(v, n))
      .sort((a, b) => {
        const x = tuple(a),
          y = tuple(b)
        return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
      })
    const next = versions.at(-1)
    if (next && next !== v) {
      obj[key] = next
      changes.push({ name, before: v, after: next })
    }
  })
  return changes
}
function escalateMajors(manifest, findings, lookup, lock) {
  const changed = []
  function update(object, key, name, spec, direct = false) {
    if (!findings[name] || !MAJOR_CONTRACTS.has(name)) return
    const match = String(spec).match(direct ? /^([~^]?)(\d+\.\d+\.\d+)$/ : /^()(\d+\.\d+\.\d+)$/)
    if (!match) return
    const [, range, before] = match
    const affected = findings[name].nodes || []
    if (
      !affected.some((node) =>
        direct ? node === 'node_modules/' + name : lock?.packages[node]?.version === before
      )
    )
      return
    const candidates = lookup(name)
      .filter(
        (v) =>
          /^\d+\.\d+\.\d+$/.test(v) &&
          tuple(v)[0] > tuple(before)[0] &&
          versionAllowed(name, before, v)
      )
      .sort((a, b) => {
        const x = tuple(a),
          y = tuple(b)
        return x[0] - y[0] || y[1] - x[1] || y[2] - x[2]
      })
    const after = candidates[0]
    if (after) {
      object[key] = range + after
      changed.push({ name, before, after })
    }
  }
  visitPins(manifest.overrides, update)
  for (const section of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies'
  ])
    for (const [name, spec] of Object.entries(manifest[section] || {}))
      update(manifest[section], name, name, spec, true)
  return changed
}
function validateManifest(before, after) {
  const a = structuredClone(before),
    b = structuredClone(after)
  function compare(x, y, parent) {
    assert.deepEqual(
      Object.keys(x || {}).sort(),
      Object.keys(y || {}).sort(),
      'Override selectors changed'
    )
    for (const k of Object.keys(x || {})) {
      const name = k === '.' ? parent : pinName(k)
      if (x[k] && typeof x[k] === 'object') {
        assert(y[k] && typeof y[k] === 'object')
        compare(x[k], y[k], name)
      } else if (x[k] !== y[k]) assert(versionAllowed(name, x[k], y[k]), 'Unsafe override: ' + k)
    }
  }
  compare(a.overrides, b.overrides)
  delete a.overrides
  delete b.overrides
  for (const section of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies'
  ]) {
    const old = a[section] || {},
      next = b[section] || {}
    assert.deepEqual(
      Object.keys(old).sort(),
      Object.keys(next).sort(),
      'Dependency identities changed'
    )
    for (const name of Object.keys(old))
      if (old[name] !== next[name]) {
        const first = String(old[name]).match(/^([~^]?)(\d+\.\d+\.\d+)$/)
        const last = String(next[name]).match(/^([~^]?)(\d+\.\d+\.\d+)$/)
        assert(
          first &&
            last &&
            first[1] === last[1] &&
            MAJOR_CONTRACTS.has(name) &&
            versionAllowed(name, first[2], last[2]),
          'Uncovered dependency or range policy change: ' + name
        )
        old[name] = next[name]
      }
  }
  assert.deepEqual(a, b, 'Non-override manifest changes require review')
}
function projects() {
  return git('ls-files', '-z', '--', 'package-lock.json', '**/package-lock.json')
    .split('\0')
    .filter(Boolean)
    .map((file) => {
      assert(!path.isAbsolute(file) && !file.split('/').includes('..'))
      const dir = path.dirname(file),
        manifest = path.join(dir, 'package.json')
      assert(
        fs.existsSync(manifest) &&
          !fs.lstatSync(file).isSymbolicLink() &&
          !fs.lstatSync(manifest).isSymbolicLink(),
        'Unsafe project path'
      )
      return dir
    })
}
function repairProject(dir) {
  const mf = path.join(dir, 'package.json'),
    lf = path.join(dir, 'package-lock.json'),
    m = fs.readFileSync(mf, 'utf8'),
    l = fs.readFileSync(lf, 'utf8')
  const before = audit(dir)
  if (!before.ids.size) {
    log(dir + ': no advisories')
    return false
  }
  try {
    const manifest = JSON.parse(m),
      oldLock = JSON.parse(l),
      cache = new Map()
    const changes = updatePins(manifest, before.findings, (name, major) => {
      assert(/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name), 'Invalid package name')
      const spec = name + '@' + major
      if (!cache.has(spec)) {
        const v = JSON.parse(run('npm', ['view', spec, 'version', '--json'], dir))
        cache.set(spec, Array.isArray(v) ? v : [v])
      }
      return cache.get(spec)
    })
    if (changes.length) {
      validateManifest(JSON.parse(m), manifest)
      fs.writeFileSync(mf, JSON.stringify(manifest, null, 2) + '\n')
      run(
        'npm',
        ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
        dir
      )
    }
    const result = JSON.parse(
      run('npm', ['audit', 'fix', '--package-lock-only', '--ignore-scripts', '--json'], dir, true)
    )
    assert(!result.error && result.audit, 'npm resolution failed')
    let after = audit(dir)
    if (after.ids.size) {
      const lock = JSON.parse(fs.readFileSync(lf, 'utf8'))
      if (unlock(lock, after.findings).length) {
        fs.writeFileSync(lf, JSON.stringify(lock, null, 2) + '\n')
        run(
          'npm',
          ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
          dir
        )
        after = audit(dir)
      }
    }
    // Try covered major repairs only after compatible updates leave advisories unresolved.
    // Never use npm audit fix --force: it can downgrade or replace unrelated parents.
    const majors = after.ids.size
      ? escalateMajors(
          manifest,
          after.findings,
          (name) => {
            const key = name + ':versions'
            if (!cache.has(key)) {
              const versions = JSON.parse(run('npm', ['view', name, 'versions', '--json'], dir))
              cache.set(key, Array.isArray(versions) ? versions : [versions])
            }
            return cache.get(key)
          },
          JSON.parse(fs.readFileSync(lf, 'utf8'))
        )
      : []
    if (majors.length) {
      validateManifest(JSON.parse(m), manifest)
      fs.writeFileSync(mf, JSON.stringify(manifest, null, 2) + '\n')
      run(
        'npm',
        ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
        dir
      )
      after = audit(dir)
      log(
        dir +
          ': major security candidates require passing consumer regression tests: ' +
          majors.map((x) => `${x.name} ${x.before} -> ${x.after}`).join(', ')
      )
    }
    const lock = JSON.parse(fs.readFileSync(lf, 'utf8'))
    if (!manifest.name) {
      lock.name = oldLock.name
      lock.packages[''].name = oldLock.packages[''].name
      fs.writeFileSync(lf, JSON.stringify(lock, null, 2) + '\n')
    }
    validateManifest(JSON.parse(m), JSON.parse(fs.readFileSync(mf, 'utf8')))
    validate(before.ids, after.ids, oldLock, lock)
    run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], dir)
    if (after.ids.size) blocked = true
    log(
      `${dir}: advisories ${before.ids.size} -> ${after.ids.size}; ${changes.length} compatible pin updates.`
    )
    if (after.ids.size)
      log('Remaining findings require review: ' + Object.keys(after.findings).join(', '))
    return true
  } catch (e) {
    blocked = true
    fs.writeFileSync(mf, m)
    fs.writeFileSync(lf, l)
    log(dir + ': repair stopped safely: ' + e.message)
    return false
  }
}
function api(endpoint, payload) {
  if (!payload) return JSON.parse(run('gh', ['api', endpoint]))
  return execFileSync('gh', ['api', endpoint, '--method', 'POST', '--input', '-'], {
    encoding: 'utf8',
    input: JSON.stringify(payload),
    maxBuffer: 1024 * 1024
  })
}
function verifyRepair(pr, ci, repo) {
  assert(
    ci?.status === 'completed' &&
      ci.conclusion === 'success' &&
      ci.event === 'workflow_dispatch' &&
      ci.path === '.github/workflows/code-quality.yml',
    'Fresh dispatched Code Quality must succeed'
  )
  assert(
    ci.head_branch.startsWith(PREFIX) && ci.head_repository.full_name === repo,
    'Untrusted workflow source'
  )
  assert(
    pr.user.login === 'github-actions[bot]' &&
      pr.body?.includes(MARKER) &&
      !pr.draft &&
      pr.state === 'open',
    'Untrusted repair PR'
  )
  assert(
    pr.head.sha === ci.head_sha &&
      pr.head.ref === ci.head_branch &&
      pr.head.repo.full_name === repo &&
      pr.base.ref === 'main',
    'Repair scope or tested head changed'
  )
}
function verifyRegressionJob(jobs, head) {
  const build = jobs
    .filter((job) => job.name === 'build' && job.head_sha === head)
    .sort((a, b) => b.id - a.id)[0]
  assert(
    build?.status === 'completed' &&
      build.conclusion === 'success' &&
      build.steps?.some(
        (step) =>
          step.name === REGRESSION_STEP &&
          step.status === 'completed' &&
          step.conclusion === 'success'
      ),
    'The exact repair needs a successful build and installed-package regression step'
  )
}
function regressionChecks(dir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
  const testScript = manifest.scripts?.test
  const configuredTest =
    testScript &&
    !/^\s*echo\s+["']Error: no test specified["']\s*&&\s*exit\s+1\s*$/.test(testScript)
  if (configuredTest) run('npm', ['run', 'test'], dir)
  else {
    const prefix = dir === '.' ? '' : dir + '/'
    const tests = git(
      'ls-files',
      '-z',
      '--',
      ...['scripts/*.test.mjs', '_shared/*.test.mjs', 'games/**/*.test.mjs'].map(
        (pattern) => prefix + pattern
      )
    )
      .split('\0')
      .filter(Boolean)
      .map((file) => path.resolve(file))
    if (tests.length) run(process.execPath, ['--test', ...tests], dir)
  }
  if (manifest.scripts?.check) run('npm', ['run', 'check'], dir)
  const scripts = path.join(dir, 'scripts')
  const tests = fs.existsSync(scripts)
    ? fs.readdirSync(scripts).filter((file) => /^security-.*\.test\.(?:mjs|cjs|js)$/.test(file))
    : []
  if (tests.length)
    run(process.execPath, ['--test', ...tests.map((file) => path.resolve(scripts, file))], dir)
  if (fs.existsSync(path.join(scripts, 'check-packaging-dependencies.cjs')))
    run(process.execPath, [path.resolve(scripts, 'check-packaging-dependencies.cjs')], dir)
  run(
    process.execPath,
    ['--test', path.join(__dirname, 'propose-npm-fixes.test.cjs')],
    dir,
    false,
    { ...process.env, SECURITY_COMPATIBILITY_PROJECT: path.resolve(dir) }
  )
  assert.equal(audit(dir).ids.size, 0, 'Regression-tested candidate still has advisories')
  log(dir + ': configured regression checks and clean audit passed before push')
}
function patchFiles(dirs) {
  return dirs.flatMap((dir) => [
    path.join(dir, 'package.json'),
    path.join(dir, 'package-lock.json')
  ])
}
function checkPatchPaths(rows, allowed) {
  assert(rows.length, 'Empty patch')
  for (const row of rows) {
    const [added, removed, file, ...extra] = row.split('\t')
    assert(
      /^\d+$/.test(added) && /^\d+$/.test(removed) && !extra.length && allowed.has(file),
      'Patch changes a file outside the existing npm manifests: ' + row
    )
  }
}
function validateTestedPatch(base, expectedBase, patch, expectedHash) {
  assert(
    /^[a-f0-9]{40}$/.test(base) && base === expectedBase,
    'Main changed after regression testing'
  )
  assert(
    /^[a-f0-9]{64}$/.test(expectedHash || '') &&
      createHash('sha256').update(patch).digest('hex') === expectedHash,
    'The patch differs from the regression-tested artifact'
  )
}
function prepare() {
  assert(
    !process.env.GH_TOKEN && !process.env.GITHUB_TOKEN,
    'Prepare must not receive write credentials'
  )
  assert(!git('status', '--porcelain'), 'Repair checkout must be clean')
  const dirs = projects(),
    originals = new Map()
  const changed = []
  for (const dir of dirs) {
    originals.set(dir, {
      manifest: JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')),
      lock: JSON.parse(fs.readFileSync(path.join(dir, 'package-lock.json'), 'utf8')),
      advisories: audit(dir).ids
    })
    if (repairProject(dir)) changed.push(dir)
  }
  assert(!blocked, 'Unresolved repair or advisories; no push is authorized')
  if (!changed.length) return log('No security patch needed')
  for (const dir of changed) {
    regressionChecks(dir)
    const before = originals.get(dir)
    validateManifest(
      before.manifest,
      JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
    )
    validate(
      before.advisories,
      audit(dir).ids,
      before.lock,
      JSON.parse(fs.readFileSync(path.join(dir, 'package-lock.json'), 'utf8'))
    )
  }
  checkPatchPaths(git('diff', '--numstat').split('\n'), new Set(patchFiles(dirs)))
  const patch = run('git', ['diff', '--no-ext-diff', '--', ...patchFiles(dirs)])
  const digest = createHash('sha256').update(patch).digest('hex')
  fs.writeFileSync(path.join(process.env.RUNNER_TEMP, 'npm-security.patch'), patch)
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'patch=true\nsha256=' + digest + '\n')
  log('Prepared a regression-tested security patch; no branch has been pushed')
}
function propose() {
  const repo = process.env.GITHUB_REPOSITORY
  assert(repo && process.env.GITHUB_REF === 'refs/heads/main')
  assert(!git('status', '--porcelain'), 'Checkout must be clean')
  const base = git('rev-parse', 'HEAD'),
    branch = PREFIX + base.slice(0, 12)
  const patchFile = process.env.SECURITY_PATCH_FILE
  const patch = fs.readFileSync(patchFile)
  const expected = process.env.SECURITY_PATCH_SHA256
  validateTestedPatch(base, process.env.SECURITY_BASE_SHA, patch, expected)
  const open = api(
    `repos/${repo}/pulls?state=open&per_page=100&head=${encodeURIComponent(repo.split('/')[0] + ':' + branch)}`
  )
  if (open.length) {
    log('Existing repair awaiting checks/review: ' + open[0].html_url)
    return
  }
  const dirs = projects()
  const files = patchFiles(dirs)
  checkPatchPaths(run('git', ['apply', '--numstat', patchFile]).trim().split('\n'), new Set(files))
  const before = new Map(
    dirs.map((dir) => [
      dir,
      {
        manifest: JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')),
        lock: JSON.parse(fs.readFileSync(path.join(dir, 'package-lock.json'), 'utf8')),
        advisories: audit(dir).ids
      }
    ])
  )
  run('git', ['apply', '--index', patchFile])
  assert.equal(
    git('diff', '--cached', '--summary'),
    '',
    'Patch adds, deletes, renames or changes file modes'
  )
  const changedDirs = new Set(
    git('diff', '--cached', '--name-only')
      .split('\n')
      .map((file) => path.dirname(file))
  )
  for (const dir of changedDirs) {
    const old = before.get(dir)
    assert(old, 'Unknown npm project')
    validateManifest(
      old.manifest,
      JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
    )
    const after = audit(dir)
    assert.equal(after.ids.size, 0, 'Candidate is no longer audit-clean')
    validate(
      old.advisories,
      after.ids,
      old.lock,
      JSON.parse(fs.readFileSync(path.join(dir, 'package-lock.json'), 'utf8'))
    )
  }
  run('git', ['checkout', '-b', branch])
  run('git', ['config', 'user.name', 'github-actions[bot]'])
  run('git', ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com'])
  run('git', ['add', '--', ...files])
  run('git', [
    'commit',
    '-m',
    'deps: Repair tested npm security updates\n\n- Resolve vulnerable pins and lockfiles, including covered major candidates.\n- Require fresh regression and Code Quality checks before merging the exact repair commit.'
  ])
  run('gh', ['auth', 'setup-git'])
  run('git', ['push', 'origin', `HEAD:refs/heads/${branch}`])
  const body =
    MARKER +
    '\n\nSecurity repair candidates from trusted main. Covered dependency major updates require passing installed-package and consumer regression tests before automatic merge. Application versions, scripts, dependency identities and range operators are preserved. Uncovered breaking changes remain visible for review.'
  const url = run('gh', [
    'pr',
    'create',
    '--repo',
    repo,
    '--base',
    'main',
    '--head',
    branch,
    '--title',
    'deps: Repair tested npm security updates',
    '--body',
    body
  ]).trim()
  api(`repos/${repo}/actions/workflows/code-quality.yml/dispatches`, { ref: branch })
  log('Created repair and dispatched Code Quality: ' + url)
}
function merge() {
  const repo = process.env.GITHUB_REPOSITORY,
    event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')),
    ci = event.workflow_run
  assert(ci?.conclusion === 'success' && ci.path === '.github/workflows/code-quality.yml')
  assert(ci.head_branch.startsWith(PREFIX) && ci.head_repository.full_name === repo)
  const head = ci.head_sha,
    prs = api(
      `repos/${repo}/pulls?state=open&per_page=100&head=${encodeURIComponent(repo.split('/')[0] + ':' + ci.head_branch)}`
    )
  assert.equal(prs.length, 1, 'Expected one open repair PR')
  const pr = prs[0]
  verifyRepair(pr, ci, repo)
  const jobs = JSON.parse(
    run('gh', [
      'api',
      `repos/${repo}/actions/runs/${ci.id}/jobs?filter=latest&per_page=100`,
      '--paginate',
      '--slurp'
    ])
  ).flatMap((page) => page.jobs)
  verifyRegressionJob(jobs, head)
  const base = git('rev-parse', 'HEAD')
  run('git', ['fetch', 'origin', head])
  assert.equal(git('merge-base', base, head), base, 'Main advanced: regenerate repair')
  assert.equal(ci.head_branch, PREFIX + base.slice(0, 12), 'Repair belongs to an older base')
  const dirs = new Set()
  for (const file of git('diff', '--name-only', base, head).split('\n')) {
    assert(/(^|\/)package(?:-lock)?\.json$/.test(file), 'Non-dependency file in repair')
    dirs.add(path.dirname(file))
  }
  assert(dirs.size)
  for (const dir of dirs) {
    const prefix = dir === '.' ? '' : dir + '/',
      load = (ref, file) => JSON.parse(git('show', `${ref}:${prefix}${file}`))
    validateManifest(load(base, 'package.json'), load(head, 'package.json'))
    const staging = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP, 'npm-security-audit-'))
    try {
      const snapshot = (ref) => {
        for (const file of ['package.json', 'package-lock.json'])
          fs.writeFileSync(path.join(staging, file), git('show', `${ref}:${prefix}${file}`))
        return audit(staging)
      }
      validate(
        snapshot(base).ids,
        snapshot(head).ids,
        load(base, 'package-lock.json'),
        load(head, 'package-lock.json')
      )
    } finally {
      fs.rmSync(staging, { recursive: true, force: true })
    }
  }
  assert.equal(
    api(`repos/${repo}/git/ref/heads/main`).object.sha,
    base,
    'Main advanced during review'
  )
  assert.equal(
    api(`repos/${repo}/pulls/${pr.number}`).head.sha,
    head,
    'Head advanced during review'
  )
  run('gh', [
    'pr',
    'merge',
    String(pr.number),
    '--repo',
    repo,
    '--squash',
    '--delete-branch',
    '--match-head-commit',
    head
  ])
  const merged = api(`repos/${repo}/pulls/${pr.number}`)
  assert.equal(merged.merged, true, 'Merge not verified')
  run('git', ['fetch', 'origin', 'main'])
  assert.equal(
    git('merge-base', '--is-ancestor', merged.merge_commit_sha, 'origin/main'),
    '',
    'Merged source is absent from main'
  )
  for (const dir of dirs)
    for (const file of ['package.json', 'package-lock.json']) {
      const name = path.join(dir, file)
      assert.equal(
        git('show', `${merged.merge_commit_sha}:${name}`),
        git('show', `${head}:${name}`),
        'Merged source differs from tested repair'
      )
    }
  log('Verified repair merge: ' + pr.html_url)
}
if (require.main === module) {
  if (process.argv.includes('--audit')) {
    for (const d of projects()) {
      const result = audit(d)
      log(d + ': ' + result.ids.size + ' npm advisories')
      if (result.ids.size) {
        blocked = true
        log('Affected packages: ' + Object.keys(result.findings).join(', '))
      }
    }
  } else if (process.argv.includes('--merge')) merge()
  else if (process.argv.includes('--prepare')) prepare()
  else if (process.argv.includes('--propose')) propose()
  else {
    let changed = false
    for (const d of projects()) changed = repairProject(d) || changed
    if (changed && process.env.GITHUB_OUTPUT)
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'patch=true\n')
  }
  if (blocked) process.exitCode = 1
}
module.exports = {
  validate,
  unlock,
  compatible,
  updatePins,
  validateManifest,
  projects,
  repairProject,
  verifyRepair,
  escalateMajors,
  versionAllowed,
  verifyRegressionJob,
  checkPatchPaths,
  validateTestedPatch
}
