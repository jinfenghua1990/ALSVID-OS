# ALSVID CX23 部署差距与验收清单

核查基准：本地工作树（包含尚未提交的 CX23 准备文件）；CX23、Cloudflare、DNS、生产数据及凭证尚未部署或验证。Neon 源库只读元数据于 2026-12-01 核对过，切换前需复核。

## 当前判断

Neon 免费套餐计算额度耗尽触发迁移讨论；目标是在 CX23 运行 ALSVID 和 PostgreSQL，R2 用于对象存储及异地备份。根级应用的 CX23 连接策略及部署草案已准备，但迁移、实机部署和切换仍未完成。

## P0：定架构与数据安全

- [ ] 第一阶段使用 CX23 PostgreSQL；确认服务器和现有生产数据源状态，准备迁移与回退。
- [ ] 若迁移：设计全量/增量数据同步、校验、停写窗口、DNS/应用切换、回切条件；单独授权后执行生产迁移。
- [ ] 评估业务文件：对象存储继续 R2；确认数据库之外是否有本地持久化文件及迁移需求。
- [ ] 为 CX23 定义密钥存储/注入与轮换。禁止密钥进入 Git、镜像和普通日志。
- [ ] 实现并验证数据库备份、R2 异地加密、校验、保留策略、告警和恢复演练；恢复私钥保存在操作员 Mac，通过 SSH 流式传给目标恢复进程，不放在 CX23。

## P0：可部署交付包

- [x] 已为当前根级 Fastify + React Admin + Next.js 应用制作 CX23 Compose 草案；不使用 `apps/alsvid-next` 的 V2 Compose/Dockerfile 替代。
- [x] 已准备 API 和 Storefront Dockerfile、受保护环境变量模板与部署/回滚 runbook；Next.js 本地生产构建通过，CX23 容器镜像尚未构建。
- [ ] 在 AMD64 容器环境验证 API 启动、Next.js standalone 构建及 `public`、`.next/static` 文件收集。
- [x] Compose 草案包含内部网络、健康检查依赖、持久化卷、重启策略、摘要固定镜像、Tunnel 服务及无公网数据库端口；配置仍待实机预检。
- [ ] 配置并验证 Cloudflare Tunnel 到 Nginx 的域名路由和 Admin 访问控制。
- [x] CX23 配置关闭 Admin Fastify、Next.js 与 Nginx 的 origin 压缩，交由 Cloudflare 边缘处理；公网压缩仍待 Cloudflare 配置和实测。
- [ ] 在 Cloudflare Compression Rules 配置并实测响应压缩。
- [x] 已提供 CX23 专用环境变量模板与部署/回滚 runbook。
- [ ] 在 CX23 放置受保护配置后运行 `scripts/cx23/preflight.sh`，并保留输出作为发布记录。

## P1：4GB RAM / 40GB 磁盘运行约束

- [x] Compose 草案写入服务内存/CPU预算；峰值和主机余量仍需在 CX23 实测。
- [x] Compose 草案设置 Docker 容器日志轮转。
- [x] 已提供 Docker daemon 全局日志限额配置模板；需在 CX23 合并、重启 Docker 并重建容器后验收。
- [x] 已提供 2 GiB swap 安装脚本；需核实主机现况后在 CX23 执行并验收。
- [x] Compose 草案设定 PostgreSQL `max_connections` 与每进程连接池上限；并发及后台任务总量仍需实测。
- [x] Compose 草案包含 PostgreSQL 起始内存参数；需按实际查询和主机内存观测调优。
- [x] 已提供不含 `-a` 的每周悬空镜像清理 timer；需在 CX23 核验当前与两个回滚版本均保留后启用。
- [x] 已提供针对 unhealthy 无状态容器的恢复 timer；PostgreSQL 异常仅告警，不自动重启。
- [ ] 配置 journald/系统日志限额与磁盘告警。
- [ ] 确认磁盘分区、Docker 镜像回收规则和备份暂存空间；清理必须保留当前与可回滚版本。
- [ ] 确认 SSH 来源限制、主机更新、Cloudflare 防火墙策略及重启恢复行为。

## P1：发布、回滚与验收

- [x] 已提供手动发布脚本：使用现有 Google Artifact Registry 约定构建并推送 AMD64 镜像，输出不可变 SHA；脚本尚未实际运行。
- [ ] 运行发布脚本并在 CX23 验证短期凭证登录、按 digest 拉取及回滚镜像保留；服务器只拉取/运行，不在 4GB 主机编译。
- [ ] 发布只更新目标服务；等待健康检查并执行应用层 smoke checks。
- [ ] 在授权维护窗口用独立 direct migration role 显式应用 schema migrations；不得赋予 runtime role schema owner 权限，也不得在应用启动时自动迁移。
- [ ] 失败时回滚到上一不可变镜像；有数据库变更时须有兼容策略，不能把镜像回滚等同数据库回滚。
- [ ] 迁移回退按是否已有 CX23 业务写入分支处理；已有目标写入时须有经授权、逐表设计并隔离演练通过的反向同步方案。目前没有通用反向同步脚本，路由回切不构成数据回退。
- [ ] 验收 www/admin 域名、TLS、登录 Cookie、API、图片/R2 上传、邮件、CMS 预览/发布与缓存刷新。
- [ ] 做一次恢复演练，并验证数据、权限、对象存储引用和恢复时长。
- [ ] 观察真实 RAM、磁盘、CPU、数据库连接和请求错误率后调整资源预算。

## 12 项基础设施优化状态

| # | 优化 | 当前实现 | CX23/外部验收 |
|---|---|---|---|
| 1 | Docker 日志限额 | Compose 每服务轮转；daemon 全局配置模板 | 合并配置、重启 Docker、重建容器并检查日志大小 |
| 2 | Next.js Standalone | `output: 'standalone'`，镜像只复制运行文件 | AMD64 构建并核验页面、静态资源和镜像体积 |
| 3 | PostgreSQL 连接上限 | PostgreSQL 50；Admin 单进程池上限 15 | 并发/慢请求压测后核验连接占用 |
| 4 | 加密备份与对账 | `age` 加密、R2 上传校验脚本；恢复客户端本地持钥并经 SSH 流式恢复；恢复后校验 owner/ACL 和 Large Object 权限；新增要求生产读取授权与停写确认的只读 snapshot manifest，对比结构、非 RLS 表行数、Large Object OID、序列和 migration checksum | 实际备份、解密、完整恢复、RLS 表行数核验、权限 SQL 与 manifest 实跑、Large Object 内容校验、限定备份 prefix 的 R2 保留策略演练 |
| 5 | 边缘压缩 | CX23 关闭 Admin Fastify、Next.js 与 Nginx 的 origin 压缩 | Cloudflare Compression Rules 和公网响应验收 |
| 6 | Hetzner Cloud Firewall | 尚未配置 | 控制台拒绝全部入站，仅按可信来源开放 SSH；确认 Tunnel 出站可用 |
| 7 | 镜像清理与回滚保留 | 每周只清理 7 天以上 dangling images，不用 `-a` | 验证当前和最近两版回滚镜像被保留后再启用 timer |
| 8 | Swap | 提供 2 GiB 幂等安装脚本 | 检查主机原有 swap、安装并验证重启后生效 |
| 9 | 磁盘告警 | 已有 70/80/90% 检查及 timer 模板 | 配置外部通知接收端并实测阈值 |
| 10 | PostgreSQL 内存 | Compose 起始值：shared_buffers 256 MiB、work_mem 4 MiB、maintenance_work_mem 64 MiB、effective_cache_size 512 MiB | 结合 4 GiB 主机真实工作负载和临时文件观测调优 |
| 11 | 故障恢复 | Compose healthcheck/restart；systemd 每两分钟恢复 unhealthy 无状态服务 | 安装后注入故障验证；PostgreSQL unhealthy 只告警，由人工判断 |
| 12 | PITR | 尚无 WAL 异地归档配置；候选路径为 WAL-G 3.0.10 → 私有 R2 S3 API | 验证 R2 所需 API 兼容性、加密密钥管理、WAL/基础备份保留、监控与指定时间点恢复演练 |

这张表记录的是配置和脚本状态；未标为 CX23/外部验收通过的项目，不能视为已在生产生效。

## 当前已有证据

- CI `.github/workflows/v2-check.yml` 只运行验证和构建，不部署。
- `infra/docker-compose.local-production.yml` 注释明确：Cloud Run 仍在线、无 PostgreSQL 服务，运行依赖 Neon/R2。
- 本地代码检查发现 Admin API 有多个写入路由模块，但没有全局维护/只读开关；CI workflow 只构建检查。仓库未发现 Cloud Scheduler 配置，不能据此推断 GCP 中没有计划任务。停写前必须从实际 GCP 项目清点 Cloud Run 服务/修订/流量、Scheduler/Tasks、其他数据库客户端和直接凭证持有者；本地 Compose 状态不能证明线上已停写。
- 根级 Admin API 运行时数据库访问集中经过 `apps/admin-api/db-pool.js`；CX23 运行时校验要求精确匹配内部主机、数据库及 `alsvid_app` 角色，并拒绝 URL 查询参数。Storefront 不直接连接 PostgreSQL，API 容器入口为 `node index.js`。仓库中另有使用 `pg.Client` 的一次性迁移/备份脚本；它们不会由此入口自动执行，不能默认视为 CX23 目标安全，切换后运行前仍须逐个核对目标和副作用。`migrate.js` 使用 `alsvid_owner` 的 direct URL 单独执行，不属于应用启动流程。
- `infra/docker/Dockerfile.v2-api` 使用 `node index.js`；这是 CX23 Compose 以受保护 `env_file` 注入变量时的预期入口。`docs/deployment-config.md` 已区分该路径与 GCP 的 `secret-bootstrap.js` 启动路径。
- 根级 `apps/admin-api/backup-production.js` 对共享 Neon 数据库做备份并上传 R2。它不是 CX23 PostgreSQL 的恢复方案。
- 已新增 CX23 Compose/导出备份恢复草案、预检、加密导出/恢复/备份脚本、PostgreSQL 角色初始化、Tunnel 配置、全局日志模板、swap/悬空镜像清理/健康恢复脚本与 systemd 模板、磁盘检查模板和操作清单；日常备份与一次性迁移快照使用同一 R2 remote 下互不重叠的 `daily/` 与 `migration/` prefix，预检会拒绝重叠配置。R2 生命周期仍未配置；这些准备均未在 CX23 实机执行。
- `scripts/cx23/publish-images.sh` 按本地 `infra/gcp/bootstrap-production.sh` 的 Artifact Registry 仓库约定手动构建/推送三个目标镜像并输出 digest；当前仅做静态检查，没有推送，也没有配置或保存 CX23 registry 登录凭证。
- 2026-12-01 只读核对 Docker Hub：Compose 中 PostgreSQL 18、Nginx 1.30.8 Alpine、cloudflared 2026.2.0 的摘要均对应公开镜像索引；两个应用 Dockerfile 使用的 Node.js 22 Alpine 摘要对应公开多架构索引（含 linux/amd64）。[PostgreSQL 18](https://hub.docker.com/layers/library/postgres/18)、[Nginx 1.30.8 Alpine](https://hub.docker.com/layers/library/nginx/1.30.8-alpine)、[cloudflared 2026.2.0](https://hub.docker.com/layers/cloudflare/cloudflared/2026.2.0)、[Node.js 22 Alpine](https://hub.docker.com/layers/library/node/22-alpine)。该只读核对不代表 CX23 已认证拉取或镜像已运行；应用镜像仍未构建/发布，按当前安排暂缓。
- Neon 只读检查确认当前 `ALSVID Production` 为 PostgreSQL 18.7，大小约 38.3 MB，有 21 个业务 schema、336 张表/视图；该规模可容纳在 40 GB 磁盘内，但不证明未来增长、并发负载或数据恢复已验收。
- 当前工作站已安装 PostgreSQL 18.6、age 1.3.2、rclone 1.76.0、Docker CLI 29.10.1 和 Compose 5.8.1；默认 `PATH` 仍命中 PostgreSQL 16.14，执行 CX23 本地工具前需显式将 `/opt/homebrew/opt/postgresql@18/bin` 放到 `PATH` 前面。Compose 5.8.1 已用临时占位环境成功解析合并配置，并静态核对了 8 个服务、无公网发布端口、摘要镜像格式、私有数据库/应用/备份/恢复网络、隔离导出网络、预期 profiles 和 PostgreSQL 持久化卷。占位配置不校验真实密钥、目标主机状态、镜像可用性或服务健康；此工作站没有 Docker 引擎，因此目标主机预检、镜像构建和端到端恢复演练仍未完成。此为 2026-12-01 本机检查结果，执行时需重新核验工具路径和版本。
- 2026-12-01 在当前工作站使用 Node.js 26 对 `apps/storefront` 执行 `npm run build` 成功，`.next/standalone/server.js`、独立生成的 `.next/static` 和 `public/robots.txt` 均存在。Next standalone 不会把静态目录自动放入 `.next/standalone`；Dockerfile 已单独复制 `.next/static` 到运行镜像。构建时未注入部署环境变量，出现 `SITE_ORIGINS` 与 `ALSVID_API_ORIGIN` 缺失提示；Dockerfile 目标为 Node.js 22，故此结果仅证明当前本地 Next 构建成功，不证明 Node.js 22/AMD64 容器构建或运行通过。
- 2026-12-01 对 `apps/admin-web` 执行 `npm run build` 成功，Vite 生成 `dist/index.html` 与静态资源；存在 `StorefrontBuilderAdmin` 约 1.2 MB（gzip 约 329 KB）的分块大小提示。该构建尚未在 Docker/Node.js 22 AMD64 镜像中验证。

## 完成部署前需要的外部验收凭据

服务器资产/系统版本、CPU/RAM/磁盘、SSH/防火墙状态、Docker 状态、域名与 Tunnel 路由、密钥配置、备份任务最近成功记录、恢复演练记录、生产健康检查和资源观测。未取得这些证据前，仓库配置齐备也不能证明已正式部署。
