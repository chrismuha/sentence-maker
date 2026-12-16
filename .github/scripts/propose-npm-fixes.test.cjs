const { test } = require('node:test')
const assert = require('node:assert/strict')
const { validate } = require('./propose-npm-fixes.cjs')

const lock = (version, root = {}) => ({
  lockfileVersion: 3,
  packages: { '': root, 'node_modules/parent': { version } }
})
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
    packages[key] = { resolved: name === 'local' ? 'file:local' : 'https://registry.npmjs.org/' + name }
    if (name !== 'unrelated') findings[name] = { name, nodes: [key], fixAvailable: name === 'major' ? { isSemVerMajor: true } : true }
  }
  assert.deepEqual(unlock({ packages }, findings), ['node_modules/parent', 'node_modules/child'])
  assert.equal(Object.keys(packages).length, 3)
})
