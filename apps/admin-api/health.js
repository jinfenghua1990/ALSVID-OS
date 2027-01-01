'use strict';
// 存活（liveness）与就绪（readiness）分离。
//
// 背景（2027-01-01 官网 502）：/api/health 以前把「进程活着」和「数据库连通」
// 绑在同一个 503 上。CX23 主机 compose 里 storefront/gateway depends_on
// admin service_healthy，数据库一断，部署时 storefront 就拉不起来，官网整站
// 502，连静态兜底首页都出不来——降级展示被健康门禁拖成了全站不可用。
//
// 现在：
// - GET /api/health        存活探针：进程能应答就 HTTP 200，body 如实带
//                          ok/database/degraded，数据库断时 ok:false。
//                          compose 健康检查与部署门禁看 HTTP 状态，官网可降级上线。
// - GET /api/health/ready  就绪探针：数据库连通且迁移完成才 200，否则 503。
//                          监控/巡检要判「业务是否真正可用」看这个，或看 body.ok。
//
// 数据库探测带超时：主机黑洞式断连时探针也要快速返回 degraded，
// 不能把存活检查一起拖到 compose healthcheck 超时。结果短缓存防公开端点被刷爆连接池。
function createHealth({ pgService, objectStorage, port, probeTimeoutMs = 3000, cacheTtlMs = 5000 } = {}) {
  let cached = null; // {at, value}
  let inflight = null;

  async function probe() {
    const base = {
      service: 'alsvid-v2',
      port,
      storage: pgService ? 'postgres' : null,
      objectStorageConfigured: !!objectStorage,
      timestamp: new Date().toISOString(),
    };
    if (!pgService) {
      return { ...base, ok: false, database: 'unconfigured', degraded: true, error: '数据库未配置' };
    }
    let timer;
    try {
      const schema = await Promise.race([
        pgService.health(),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const error = new Error('数据库连接不可用');
            error.code = 'ALSVID_DB_PROBE_TIMEOUT';
            reject(error);
          }, probeTimeoutMs);
          if (timer.unref) timer.unref();
        }),
      ]);
      return {
        ...base,
        ok: true,
        database: 'connected',
        degraded: false,
        pendingOptionalMigrations: schema.pendingOptionalMigrations,
      };
    } catch (error) {
      const migrationsPending = error && error.code === 'ALSVID_MIGRATIONS_PENDING';
      // 只暴露错误类别（不带主机/账号/原始消息），方便区分主机侧故障：
      // dns=容器名解析不到（1Panel PG 改名/不在同一网络）、refused=PG 没在监听、
      // auth=密码/角色问题、too-many-connections=连接数打满、timeout=黑洞式断连。
      const code = String((error && error.code) || '');
      const databaseError = migrationsPending ? 'migrations-pending'
        : ['ENOTFOUND', 'EAI_AGAIN'].includes(code) ? 'dns'
        : code === 'ECONNREFUSED' ? 'refused'
        : ['28P01', '28000'].includes(code) ? 'auth'
        : code === '53300' ? 'too-many-connections'
        : ['ALSVID_DB_PROBE_TIMEOUT', 'ETIMEDOUT', 'ECONNRESET', 'EPIPE'].includes(code) ? 'timeout'
        : 'other';
      return {
        ...base,
        ok: false,
        database: migrationsPending ? 'migrations-pending' : 'unavailable',
        databaseError,
        degraded: true,
        error: migrationsPending ? '数据库迁移未完成' : '数据库连接不可用',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function status() {
    const now = Date.now();
    if (cached && now - cached.at < cacheTtlMs) return cached.value;
    if (!inflight) {
      inflight = probe()
        .then((value) => {
          cached = { at: Date.now(), value };
          return value;
        })
        .finally(() => { inflight = null; });
    }
    return inflight;
  }

  return {
    status,
    // 存活：HTTP 恒 200（进程能跑到这里就是活着），健康与否看 body。
    async liveness() {
      return status();
    },
    // 就绪：数据库不通/迁移未完成 -> 503。
    async readiness(req, reply) {
      const value = await status();
      if (!value.ok) reply.code(503);
      return value;
    },
  };
}

module.exports = { createHealth };
