/**
 * 信任栅栏：让 /api/qzone 下的 HTTP 接口只接受宿主已认证的连接。
 *
 * 背景：插件路由是直接挂在宿主 webServer 上的，宿主自己的登录 cookie 校验
 * 在路由分发之前的全局层，但同机其它进程、被打开的本地页面发起的请求
 * 仍然可能落到插件路由上。发说说、退出登录这类写操作不能只靠"端口是
 * 127.0.0.1"来保证安全，所以每个请求先问一遍宿主的 connection 服务。
 *
 * 决策规则（与 DSH 0.2.2/0.2.3 的 requestRejection 语义一致）：
 *   undefined / null  → 放行
 *   401 / 403 等状态码 → 按该状态码拒绝
 *   服务缺失、类型不对、抛错 → 503 fail-closed（宁可面板打不开，也不裸奔）
 */

/** 取宿主的 connection 服务：优先 fiber 绑定的属性，其次 ctx.get。 */
export function resolveConnection(ctx) {
  try {
    if (ctx && ctx.connection) return ctx.connection
  } catch {}
  try {
    if (ctx && typeof ctx.get === 'function') return ctx.get('connection')
  } catch {}
  return undefined
}

/**
 * @param connection 宿主 connection 服务（可能为 undefined）
 * @param req Node 请求对象
 * @param res Node 响应对象（只用于兜底，成功路径不会写）
 * @param sendJson (res, statusCode, body) => void
 * @returns true = 已拒绝并写了响应，调用方应立即 return
 */
export function trustGuard(connection, req, res, sendJson) {
  try {
    if (!connection || typeof connection.requestRejection !== 'function') {
      sendJson(res, 503, { ok: false, message: 'connection guard unavailable' })
      return true
    }
    const rejection = connection.requestRejection(req)
    if (rejection === undefined || rejection === null) return false
    const status = typeof rejection === 'number' ? rejection : 403
    sendJson(res, status, { ok: false, message: 'request rejected' })
    return true
  } catch {
    try { sendJson(res, 503, { ok: false, message: 'connection guard unavailable' }) } catch {}
    return true
  }
}
