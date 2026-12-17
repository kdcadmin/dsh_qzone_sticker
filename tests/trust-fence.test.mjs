import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveConnection, trustGuard } from '../lib/trust-fence.js'

function recorder() {
  const calls = []
  const sendJson = (_res, code, body) => { calls.push({ code, body }) }
  return { calls, sendJson }
}

test('已认证请求放行，不写响应', () => {
  const { calls, sendJson } = recorder()
  const connection = { requestRejection: () => undefined }
  assert.equal(trustGuard(connection, {}, {}, sendJson), false)
  assert.equal(calls.length, 0)
})

test('来源不可信返回 403 并拒绝', () => {
  const { calls, sendJson } = recorder()
  const connection = { requestRejection: () => 403 }
  assert.equal(trustGuard(connection, {}, {}, sendJson), true)
  assert.equal(calls[0].code, 403)
})

test('未登录返回 401 并拒绝', () => {
  const { calls, sendJson } = recorder()
  const connection = { requestRejection: () => 401 }
  assert.equal(trustGuard(connection, {}, {}, sendJson), true)
  assert.equal(calls[0].code, 401)
})

test('connection 服务缺失时 fail-closed 503', () => {
  const { calls, sendJson } = recorder()
  assert.equal(trustGuard(undefined, {}, {}, sendJson), true)
  assert.equal(calls[0].code, 503)
})

test('requestRejection 抛错时 fail-closed 503', () => {
  const { calls, sendJson } = recorder()
  const connection = { requestRejection: () => { throw new Error('boom') } }
  assert.equal(trustGuard(connection, {}, {}, sendJson), true)
  assert.equal(calls[0].code, 503)
})

test('非数字返回一律按 403 处理', () => {
  const { calls, sendJson } = recorder()
  const connection = { requestRejection: () => 'nope' }
  assert.equal(trustGuard(connection, {}, {}, sendJson), true)
  assert.equal(calls[0].code, 403)
})

test('resolveConnection 优先读 fiber 属性，其次 ctx.get', () => {
  const direct = { requestRejection() {} }
  assert.equal(resolveConnection({ connection: direct }), direct)
  const viaGet = { requestRejection() {} }
  assert.equal(resolveConnection({ get: (k) => (k === 'connection' ? viaGet : undefined) }), viaGet)
  assert.equal(resolveConnection({}), undefined)
  assert.equal(resolveConnection({ connection: null, get: () => { throw new Error('x') } }), undefined)
})
