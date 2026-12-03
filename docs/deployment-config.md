# 部署配置清单（8089 管理后台 / 8091 独立商城）

目的：**开发（Neon 测试库）与生产（CX23 新建 PostgreSQL 18）共用同一套源码，仅通过环境变量与部署配置切换。**
源码目录统一为 `apps/admin-api/`（8089）、`apps/admin-web/`（Admin 静态资源）与 `apps/storefront/`（8091）。

## 一、8089（Fastify 管理后台 + API）

| 变量 | 必填 | 说明 |
|---|---|---|
| `PORT` | 是 | 监听端口，默认 `8089` |
| `ALSVID_DATABASE_TARGET` | CX23 必填 | 留空或 `neon` 时走 Neon；设为 `cx23` 时启用 CX23 角色/主机校验与共享连接池 |
| `ALSVID_DATABASE_HOST` | CX23 必填 | CX23 内部服务名，固定 `postgres` |
| `ALSVID_DATABASE_NAME` | CX23 必填 | CX23 数据库名（如 `alsvid`） |
| `ALSVID_DATABASE_POOL_MAX` | 可选 | CX23 单进程共享池上限，默认 `15`（合法范围 `1`–`50`） |
| `ALSVID_DISABLE_ORIGIN_COMPRESSION` | CX23 建议 `1` | 交由 Cloudflare 边缘压缩，关闭源站 gzip |
| `DATABASE_URL` | 是 | 应用连接串。Neon 支持 `-pooler`；CX23 必须为 `alsvid_app` 角色、无查询参数 |
| `DATABASE_URL_UNPOOLED` / `DIRECT_DATABASE_URL` | 迁移时 | 直连串，`node migrate.js` 用；CX23 必须用 `alsvid_owner` 角色 |
| `OBJECT_STORAGE_ENDPOINT` / `_BUCKET` / `_ACCESS_KEY` / `_SECRET_KEY` | 是 | Cloudflare R2 / S3 兼容对象存储 |
| `ALSVID_PREVIEW_SECRET` | 是 | 预览令牌 HMAC 密钥，**至少 32 字节**（不足视为未配置并返回 503） |
| `ALSVID_REVALIDATE_TOKEN` | 是 | 8089 → 8091 缓存刷新密钥，**至少 16 字节** |
| `ALSVID_STOREFRONT_ORIGIN` | 是 | 8091 的**内部**地址，如 `http://127.0.0.1:8091`（本地）或 `http://storefront:8091`（CX23） |
| `ALSVID_STOREFRONT_PUBLIC_ORIGIN` | 是 | 8091 的**对外**地址（后台预览打开），如 `https://www.alsvidbike.com` |
| `ALSVID_LAYOUT_VERSION_STRICT` | 上线必须 `1` | 版本快照失败时阻止发布 |
| `ALSVID_SECRET_JSON` | 本地/容器可选 | JSON 注入上述键（免 gcloud 读取 Secret Manager） |

> 内部地址与对外地址必须分开配：`ALSVID_STOREFRONT_ORIGIN` 走内网，浏览器访问不到；
> `ALSVID_STOREFRONT_PUBLIC_ORIGIN` 是对外域名。混用会导致「预览打不开」或「刷新连不上」。

**启动方式对比**：
- **本地开发 / 测试库（Neon）**：在 `apps/admin-api` 运行 `npm run start:production` 走 `secret-bootstrap.js` 读取 Neon 测试库凭证启动 `8089`；或使用根目录 `./start-local.sh` 读取 `.env.test.local` 启动隔离 `18089 / 18091`。
- **CX23 容器部署**：`infra/docker-compose.cx23.yml` 通过 root 保护的 `env_file` 注入变量，并在 `index.js` 启动前调用 `cx23-preflight.js` 校验，因此容器直接运行 `node index.js`。应用启动不会自动建库或执行迁移，新建库须先执行 `scripts/cx23/init-fresh-db.sh`。

## 二、8091（Next.js 独立商城）

| 变量 | 必填 | 说明 |
|---|---|---|
| `ALSVID_API_ORIGIN` | 是 | 服务端访问 8089 的内部地址（如 `http://127.0.0.1:8089` 或 `http://admin:8089`）。生产缺失时 `/api` 返回 503 并抛 `ApiConfigurationError` |
| `SITE_ORIGINS` | 是 | 浏览器访问本站来源，逗号分隔。生产必须为 `https://...`，决定 Cookie `Secure` 标记 |
| `SITE_URL` | 生产必填 | 对外规范地址（canonical / sitemap / JSON-LD），优先于回退值 |
| `ALSVID_REVALIDATE_TOKEN` | 是 | 与 8089 同值（至少 16 字节） |
| `NODE_ENV` | 是 | `production` 时开启严格配置校验 |

## 三、CX23 新建库与上线前必查

1. CI 与镜像：推送 `main` 后，确认 `.github/workflows/v2-check.yml` 通过且 `cx23-publish-images.yml` 输出三条 `ghcr.io/.../@sha256:...` 摘要。
2. 预检：在 CX23 将摘要与受保护秘密配置填入 `/opt/alsvid/config/cx23.env` 与 `/opt/alsvid/secrets/*`，执行 `sudo scripts/cx23/preflight.sh /opt/alsvid/config/cx23.env`。
3. 新建库初始化：先仅启动 `postgres`，运行 `sudo ALSVID_ALLOW_FRESH_DB_INIT=YES scripts/cx23/init-fresh-db.sh /opt/alsvid/config/cx23.env` 完成 `db:init`、`db:migrate`（`001`–`201` + 标准字典）以及 `alsvid_app` / `alsvid_backup` 最小权限授予与校验。
4. 启动服务与验收：执行 `docker compose ... --profile app up -d` 启动业务容器，运行 `node scripts/check-storefront-connectivity.mjs --admin=https://admin.alsvidbike.com --site=https://www.alsvidbike.com`。
