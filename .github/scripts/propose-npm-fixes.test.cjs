const { test } = require('node:test')
const assert = require('node:assert/strict')
const { validate } = require('./propose-npm-fixes.cjs')

const lock = (version, root = {}) => ({
  lockfileVersion: 3,
  packages: {
    '': root,
    'node_modules/parent': {
      version,
      resolved: 'https://registry.npmjs.org/parent/-/parent.tgz',
      integrity: 'sha512-fixture'
    }
  }
})

test('advance vulnerable override pins within each existing compatibility line', () => {
  const { updatePins, validateManifest } = require('./propose-npm-fixes.cjs')
  const before = {
    name: 'fixture',
    version: '1.0.0',
    scripts: { test: 'node test.js' },
    overrides: {
      minimatch: '11.0.13',
      'js-yaml@4': '4.3.2',
      '@scope/pkg': '0.2.1',
      'dir-compare': { minimatch: { '.': '3.1.5', 'brace-expansion': '1.1.21' } },
      unrelated: '1.0.0',
      ranged: '^1.0.0'
    }
  }
  const next = structuredClone(before)
  const versions = {
    minimatch: ['3.1.5', '3.1.6', '11.0.33', '12.0.0'],
    'js-yaml': ['4.3.3', '5.6.2'],
    '@scope/pkg': ['0.2.2', '0.3.0']
  }
  updatePins(next, { minimatch: {}, 'js-yaml': {}, '@scope/pkg': {} }, (name) => versions[name])
  assert.equal(next.overrides.minimatch, '11.0.33')
  assert.equal(next.overrides['dir-compare'].minimatch['.'], '3.1.6')
  assert.equal(next.overrides['dir-compare'].minimatch['brace-expansion'], '1.1.21')
  assert.equal(next.overrides['js-yaml@4'], '4.3.3')
  assert.equal(next.overrides['@scope/pkg'], '0.2.2')
  assert.equal(next.overrides.unrelated, '1.0.0')
  validateManifest(before, next)
  for (const edit of [
    (p) => (p.version = '2.0.0'),
    (p) => (p.scripts.test = 'unsafe'),
    (p) => (p.overrides.minimatch = '12.0.0'),
    (p) => (p.overrides.minimatch = '11.0.12'),
    (p) => (p.overrides.minimatch = '^11.0.33'),
    (p) => delete p.overrides.unrelated,
    (p) => (p.overrides['@scope/pkg'] = '0.3.0')
  ]) {
    const bad = structuredClone(next)
    edit(bad)
    assert.throws(() => validateManifest(before, bad))
  }
})

test('reject changed source identities and missing integrity', () => {
  for (const change of [
    (p) => delete p.integrity,
    (p) => (p.resolved = 'https://untrusted.invalid/package.tgz'),
    (p) => (p.link = true)
  ]) {
    const next = lock('1.2.1')
    change(next.packages['node_modules/parent'])
    assert.throws(() => validate(before, new Set(), lock('1.2.0'), next))
  }
})

test('only the successful exact-head CI run for the bot repair can authorize merge', () => {
  const { verifyRepair } = require('./propose-npm-fixes.cjs')
  const repo = 'owner/project',
    branch = 'automation/npm-security-fixes-123456789abc'
  const ci = {
    status: 'completed',
    conclusion: 'success',
    event: 'workflow_dispatch',
    path: '.github/workflows/code-quality.yml',
    head_branch: branch,
    head_sha: 'a'.repeat(40),
    head_repository: { full_name: repo }
  }
  const pr = {
    user: { login: 'github-actions[bot]' },
    body: '<!-- npm-security-repair-v2 -->',
    state: 'open',
    draft: false,
    head: { sha: ci.head_sha, ref: branch, repo: { full_name: repo } },
    base: { ref: 'main' }
  }
  verifyRepair(pr, ci, repo)
  for (const edit of [
    (p) => (p.head.sha = 'b'.repeat(40)),
    (p) => (p.head.repo.full_name = 'fork/project'),
    (p) => (p.base.ref = 'other'),
    (p) => (p.draft = true),
    (p) => (p.state = 'closed'),
    (p) => (p.user.login = 'dependabot[bot]'),
    (p) => (p.body = ''),
    (p) => (p.head.ref = 'other')
  ]) {
    const bad = structuredClone(pr)
    edit(bad)
    assert.throws(() => verifyRepair(bad, ci, repo))
  }
  for (const edit of [
    (c) => (c.status = 'in_progress'),
    (c) => (c.conclusion = 'failure'),
    (c) => (c.event = 'pull_request'),
    (c) => (c.path = '.github/workflows/unrelated.yml'),
    (c) => (c.head_repository.full_name = 'fork/project'),
    (c) => (c.head_branch = 'main')
  ]) {
    const bad = structuredClone(ci)
    edit(bad)
    assert.throws(() => verifyRepair(pr, bad, repo))
  }
})

test(
  'repair execution restores original bytes after unsafe resolution or failed clean install',
  { skip: process.platform === 'win32' },
  (t) => {
    const fs = require('node:fs'),
      path = require('node:path'),
      { execFileSync, spawnSync } = require('node:child_process')
    const tempRoot = path.resolve('tmp')
    fs.mkdirSync(tempRoot, { recursive: true })
    const dir = fs.mkdtempSync(path.join(tempRoot, 'npm-repair-test-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const bin = path.join(dir, 'bin')
    fs.mkdirSync(bin)
    const npm = `#!/usr/bin/env node
const fs=require('node:fs');const args=process.argv.slice(2);const file='package-lock.json';const lock=JSON.parse(fs.readFileSync(file));
if(args[0]==='view'){console.log(JSON.stringify(['1.0.1']));process.exit(0)}
if(args[0]==='ci'){if(process.env.FIXTURE_MODE==='ci-failure')process.exit(2);process.exit(0)}
if(args[0]==='install'||(args[0]==='audit'&&args[1]==='fix')){lock.packages['node_modules/parent'].version=process.env.FIXTURE_MODE==='major'?'2.0.0':'1.0.1';fs.writeFileSync(file,JSON.stringify(lock));console.log(JSON.stringify({audit:{}}));process.exit(0)}
const vulnerable=lock.packages['node_modules/parent'].version==='1.0.0'||process.env.FIXTURE_MODE==='unresolved';
console.log(JSON.stringify({auditReportVersion:2,metadata:{vulnerabilities:{total:vulnerable?1:0}},vulnerabilities:vulnerable?{parent:{name:'parent',nodes:['node_modules/parent'],fixAvailable:true,via:[{source:1,url:'https://example.invalid/advisory'}]}}:{}}));process.exit(vulnerable?1:0)
`
    fs.writeFileSync(path.join(bin, 'npm'), npm, { mode: 0o755 })
    execFileSync('git', ['init', '-q'], { cwd: dir })
    const manifest =
      '{ "name": "fixture", "version": "1.0.0", "overrides": {"parent":"1.0.0"}, "scripts": {"install":"exit 99"} }\n'
    const originalLock = JSON.stringify(lock('1.0.0', { name: 'fixture', version: '1.0.0' })) + '\n'
    fs.writeFileSync(path.join(dir, 'package.json'), manifest)
    fs.writeFileSync(path.join(dir, 'package-lock.json'), originalLock)
    execFileSync('git', ['add', 'package.json', 'package-lock.json'], { cwd: dir })
    for (const mode of ['major', 'ci-failure', 'unresolved', 'compatible']) {
      fs.writeFileSync(path.join(dir, 'package.json'), manifest)
      fs.writeFileSync(path.join(dir, 'package-lock.json'), originalLock)
      const result = spawnSync(process.execPath, [require.resolve('./propose-npm-fixes.cjs')], {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: bin + path.delimiter + process.env.PATH,
          FIXTURE_MODE: mode,
          GITHUB_STEP_SUMMARY: '',
          GITHUB_OUTPUT: ''
        }
      })
      if (mode === 'compatible') {
        assert.equal(result.status, 0, result.stderr)
        assert.equal(
          JSON.parse(fs.readFileSync(path.join(dir, 'package.json'))).overrides.parent,
          '1.0.1'
        )
        assert.equal(
          JSON.parse(fs.readFileSync(path.join(dir, 'package-lock.json'))).packages[
            'node_modules/parent'
          ].version,
          '1.0.1'
        )
      } else {
        assert.equal(result.status, 1, mode + ': ' + result.stdout + result.stderr)
        assert.equal(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'), manifest)
        assert.equal(fs.readFileSync(path.join(dir, 'package-lock.json'), 'utf8'), originalLock)
      }
    }
  }
)

// Enable installed-package integration checks after npm ci, including nested projects.
for (const project of process.env.SECURITY_COMPATIBILITY_PROJECT === 'all'
  ? require('./propose-npm-fixes.cjs').projects()
  : process.env.SECURITY_COMPATIBILITY_PROJECT
    ? [process.env.SECURITY_COMPATIBILITY_PROJECT]
    : []) {
  const fs = require('node:fs'),
    path = require('node:path'),
    { createRequire } = require('node:module')
  const root = path.resolve(project)
  assert(fs.existsSync(path.join(root, 'package.json')), 'Compatibility project does not exist')
  const locked = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'))).packages
  const req = createRequire(path.join(root, 'package.json'))
  const installed = (name) => {
    if (!locked['node_modules/' + name]) return null
    return req(name)
  }
  test(
    project + ': patched packaging libraries preserve filesystem and document APIs',
    async (t) => {
      const tempRoot = path.join(root, 'tmp')
      fs.mkdirSync(tempRoot, { recursive: true })
      const dir = fs.mkdtempSync(path.join(tempRoot, 'security-compatibility-'))
      t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
      fs.mkdirSync(path.join(dir, 'input/ignored'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'input/one.txt'), 'one')
      fs.writeFileSync(path.join(dir, 'input/ignored/two.txt'), 'two')
      const glob = installed('glob')
      if (glob) {
        assert.deepEqual(
          glob.globSync('**/*.txt', {
            cwd: path.join(dir, 'input'),
            ignore: ['ignored/**'],
            nodir: true
          }),
          ['one.txt']
        )
        assert.deepEqual(
          await glob.glob('**/*.txt', {
            cwd: path.join(dir, 'input'),
            ignore: ['ignored/**'],
            nodir: true
          }),
          ['one.txt']
        )
      }
      const mm = installed('minimatch')
      if (mm) {
        const match = typeof mm === 'function' ? mm : mm.minimatch
        assert(match('a/file.txt', '**/*.txt'))
        assert(!match('a/file.js', '**/*.txt'))
      }
      const tar = installed('tar')
      if (tar) {
        const archive = path.join(dir, 'input.tar')
        await tar.c({ file: archive, cwd: path.join(dir, 'input') }, ['one.txt'])
        fs.mkdirSync(path.join(dir, 'extracted'))
        await tar.x({ file: archive, cwd: path.join(dir, 'extracted') })
        assert.equal(fs.readFileSync(path.join(dir, 'extracted/one.txt'), 'utf8'), 'one')
      }
      const yaml = installed('js-yaml')
      if (yaml) {
        const value = { name: 'Packaging', values: [1, 2] }
        assert.deepEqual(yaml.load(yaml.dump(value)), value)
      }
      const compare = installed('dir-compare')
      if (compare)
        assert.equal(
          compare.compareSync(path.join(dir, 'input'), path.join(dir, 'input'), {
            compareContent: true,
            includeFilter: '*.txt'
          }).same,
          true
        )
      const filelist = installed('filelist')
      if (filelist) {
        const list = new filelist.FileList()
        list.include(path.join(dir, 'input/*.txt'))
        assert.deepEqual(list.toArray(), [path.join(dir, 'input/one.txt')])
      }
      const asar = installed('@electron/asar')
      if (asar) {
        const archive = path.join(dir, 'app.asar')
        await asar.createPackage(path.join(dir, 'input'), archive)
        assert.equal(asar.extractFile(archive, 'one.txt').toString(), 'one')
        assert(asar.listPackage(archive).includes('/ignored/two.txt'))
      }
    }
  )
}
const before = new Set(['a', 'b'])
test('accept compatible parent updates that reduce the advisory set', () => {
  validate(before, new Set(['b']), lock('1.2.0'), lock('1.3.0'))
  validate(before, new Set(), lock('0.2.0'), lock('0.2.1'))
})
test('reject regressions and changed workspace declarations', () => {
  for (const v of ['2.0.0', '1.1.9', '1.2.0-beta.2']) {
    assert.throws(() => validate(before, new Set(), lock('1.2.0'), lock(v)))
  }
  assert.throws(() => validate(before, new Set(), lock('0.2.0'), lock('0.3.0')))
  assert.throws(() => validate(before, new Set(), lock('1.2.0'), lock('1.2.1', { name: 'other' })))
  for (const after of [before, new Set(['c'])]) {
    assert.throws(() => validate(before, after, lock('1.2.0'), lock('1.2.1')))
  }
})
test('re-resolve reported parents and children without unlocking pinned or local modules', () => {
  const { unlock } = require('./propose-npm-fixes.cjs')
  const packages = {}
  const findings = {}
  for (const name of ['parent', 'child', 'major', 'local', 'unrelated']) {
    const key = 'node_modules/' + name
    packages[key] = {
      resolved: name === 'local' ? 'file:local' : 'https://registry.npmjs.org/' + name
    }
    if (name !== 'unrelated')
      findings[name] = {
        name,
        nodes: [key],
        fixAvailable: name === 'major' ? { isSemVerMajor: true } : true
      }
  }
  assert.deepEqual(unlock({ packages }, findings), ['node_modules/parent', 'node_modules/child'])
  assert.equal(Object.keys(packages).length, 3)
})
