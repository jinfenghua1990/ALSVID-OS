# CX23 部署与运维手册

本目录用于 **本地开发（Neon 测试库） → 同步 GitHub（GHCR 构建 `linux/amd64` 镜像） → 部署到 Hetzner CX23（新建独立 PostgreSQL 18 数据库）** 的生产运行与备份运维。

> 仓库内仅保存模板与脚本，任何真实密码、Tunnel Token、R2 密钥或 `.env` 文件均保存在 CX23 宿主机受保护目录（`/opt/alsvid/secrets/` 与 `/opt/alsvid/config/`），禁止提交到 Git。

---

## 一、GitHub 构建与 CX23 镜像准备

1. 本地开发测试完成后提交分支并合并到 `main`。
2. GitHub Actions `.github/workflows/cx23-publish-images.yml` 会自动为 `linux/amd64` 构建并推送三个镜像到 GHCR：
   - `ghcr.io/jinfenghua1990/alsvid-admin`
   - `ghcr.io/jinfenghua1990/alsvid-storefront`
   - `ghcr.io/jinfenghua1990/alsvid-backup`
3. 在对应 GitHub Actions Run Summary 复制输出的 `ALSVID_ADMIN_IMAGE`、`ALSVID_STOREFRONT_IMAGE`、`ALSVID_BACKUP_IMAGE`（带不可变 `@sha256:...` 摘要）。
4. CX23 若尚未登录 GHCR（私有包场景），使用最小只读 `read:packages` PAT 在宿主机执行 `docker login ghcr.io`，随后拉取镜像。不在 4GB RAM 主机现场编译 Next.js。

---

## 二、CX23 宿主机首次初始化（新建数据库）

### 1. 准备目录与受保护密钥文件
Docker Compose 2.30+ 使用 `format: raw` 挂载 `env_file`，不需再对 `$` 做转义（若数据库连接密码含特殊字符仍需按 URL 做 percent-encode）。

```sh
sudo install -d -m 0755 /opt/alsvid /opt/alsvid/config
sudo install -d -m 0700 /opt/alsvid/secrets
```

参考仓库 `infra/cx23*.example` 创建以下受保护文件：
- `/opt/alsvid/secrets/postgres-password`、`owner-password`、`app-password`、`backup-password`、`tunnel-token`、`rclone.conf`：全部 `root:root`，权限 `0444`（父目录 `0700` 隔绝非 root 用户，容器内非 root 用户可读挂载秘密），**每个角色密码至少 32 字节且互不相同、单行无换行**。
- `/opt/alsvid/secrets/admin.env`、`storefront.env`、`backup.env`、`restore.env`：全部 `root:root`，权限 `0600`；`restore.env` 中 `ALSVID_ALLOW_CX23_RESTORE=no`。
- `/opt/alsvid/config/cx23.env`：参考 [infra/cx23.env.example](../../infra/cx23.env.example) 填入 GHCR 不可变摘要与公开域名。

推荐同步配置宿主机优化（Docker daemon 日志限额 & 2 GiB Swap）：
- 将 [infra/docker/daemon.json.cx23.example](../../infra/docker/daemon.json.cx23.example) 合并进 `/etc/docker/daemon.json`，验证 JSON 后重启 Docker。
- 检查无现有 swap 后执行 `sudo scripts/cx23/install-swap.sh`。

### 2. 运行部署前配置预检
```sh
sudo /opt/alsvid/scripts/cx23/preflight.sh /opt/alsvid/config/cx23.env
```
预检会校验 7 个 Compose 服务定义、不可变 `sha256` 镜像引用、容器日志 `30m x 3` 限制、角色密码隔离、env 文件语法、R2 rclone 配置、HTTPS 来源、`ALSVID_LAYOUT_VERSION_STRICT=1` 以及权限检查。

### 3. 拉取镜像并仅启动 PostgreSQL
PostgreSQL 首次启动空数据卷时会自动执行 `infra/postgres/initdb/10-alsvid-roles.sh`，创建 `alsvid_owner`、`alsvid_app`、`alsvid_backup` 并移交库所有权给 `alsvid_owner`：

```sh
cd /opt/alsvid
docker compose --env-file /opt/alsvid/config/cx23.env \
  -f infra/docker-compose.cx23.yml \
  -f infra/docker-compose.cx23-backup.yml pull
docker compose --env-file /opt/alsvid/config/cx23.env \
  -f infra/docker-compose.cx23.yml \
  -f infra/docker-compose.cx23-backup.yml up -d --wait postgres
```

### 4. 初始化全新业务库（`db:init` + `001`–`201` 迁移 + 角色最小权限校验）
```sh
sudo ALSVID_ALLOW_FRESH_DB_INIT=YES /opt/alsvid/scripts/cx23/init-fresh-db.sh /opt/alsvid/config/cx23.env
```
该脚本仅对不含 `alsvid_v2` 的全新空库生效，依次使用 `alsvid_owner` 运行 `node init-postgres.js`、`node migrate.js`（执行全部迁移并写入标准字典），最后执行 `grant-restored-roles.sql` 与 `verify-restored-roles.sql` 验证 `alsvid_app` 与 `alsvid_backup` 权限边界。

### 5. 启动应用栈并验收
```sh
docker compose --env-file /opt/alsvid/config/cx23.env \
  -f infra/docker-compose.cx23.yml \
  -f infra/docker-compose.cx23-backup.yml \
  --profile app up -d
```
在 Cloudflare Tunnel 中将 `www.alsvidbike.com` 指向 `gateway:8080`、将 `admin.alsvidbike.com` 指向 `gateway:8081`（建议为后台域配 Cloudflare Access 额外保护），并配置 Cloudflare Compression Rules（因 CX23 已在 Nginx/Fastify/Next 关闭源站压缩）。

上线后运行只读连通性与三语检查：
```sh
node scripts/check-storefront-connectivity.mjs \
  --admin=https://admin.alsvidbike.com \
  --site=https://www.alsvidbike.com
```

---

## 三、日常开发同步与版本发布流程

1. 在 Mac 的 `~/Projects/ALSVID-OS` 开发，以 Neon 测试库验证。Mac 登录期间，`com.alsvid.github-sync` 每 15 分钟检查一次已提交的本地 `main`，只允许快进推送到 GitHub。开发分支可通过 PR 合入 `main`。远端领先或分叉时先同步并审查差异。
2. `main` 的 push 运行构建检查，不触发部署。`cx23-publish-images.yml` 每天北京时间 03:15 定时运行，也可手动触发。它将镜像推送到 GHCR，并从 GitHub `production` 环境通过受限 SSH 命令把同次构建的镜像摘要交给 CX23。
3. 现有 CX23 生产栈使用 `/opt/alsvid/config/compose.yml` 和 1Panel 已运行的 PostgreSQL。首次部署由 GitHub `production` 环境 Secrets 注入数据库应用角色密码和 R2 凭证，写入宿主机受保护的 Admin、Storefront 配置。后续发布沿用此配置。
4. CX23 仅在镜像和网关健康检查通过后记录部署成功。失败时恢复上一套通过检查的镜像；首次部署失败时停止应用容器。
5. 在 GitHub Actions 的构建检查摘要查看“CX23 数据库结构检查”。第一组对比 PR 基线或推送前提交，第二组对比最近一次成功的 main 发布工作流。即使本次只改前端，第二组仍能显示之前累计的结构变化。工作流跳过部署也可能显示成功，须同时查看 deploy 步骤和实际版本。
6. 数据库结构变更会暂停自动部署。安排维护窗口、按部署实例的迁移规程验证并经授权执行后，再更新宿主机批准的 schema 摘要并重跑该版本。镜像回退不执行数据库回退。

GitHub `production` 环境使用 `CX23_DEPLOY_KEY`、`CX23_DB_APP_PASSWORD`、`CX23_R2_ENDPOINT`、`CX23_R2_BUCKET`、`CX23_R2_ACCESS_KEY_ID`、`CX23_R2_SECRET_ACCESS_KEY` 六个基础 Secret；启用注册邮件还需要 `CX23_RESEND_API_KEY`（Resend 仅发信权限）。安装在 CX23 上的 `/opt/alsvid/bin/deploy-release` 对应该目录下的 `deploy-release.sh`，更新脚本时需要同步更新受限命令的安装副本。邮件配置变更必须先由获授权的宿主机管理员审核并安装新版 `/opt/alsvid/bin/deploy-release`，再合并启用密钥的工作流。新版脚本通过既有受限 SSH 标准输入接收密钥，保留其他 `admin.env` 设置和已有验证码签名密钥，原子更新邮件配置；失败时还原环境文件并回滚镜像。旧版脚本不会将新密钥写入已部署的服务器。发布健康检查仅确认邮件配置就绪，不代表外部投递成功；发布后还须实测官网注册邮件及 Reply-To。

---

## 四、自动备份与灾备恢复

ALSVID 使用两条独立备份链路，所有备份批次统一使用北京时间版本号 `YYYY.MMDD.HHmm`，例如 `2026.1204.2309`：

- **对象存储**：正式 Cloudflare R2 → CX23 持久化对象副本 → Google Drive 异地归档。
- **数据库**：CX23 PostgreSQL 正式库 → 独立 Neon 项目 `ALSVID-Backup` → Google Drive 加密归档。

### 1. 频率与恢复目标

- CX23 对象副本：每小时同步一次，变更和源端删除的旧对象移动到版本历史目录，不执行无历史保护的镜像删除。
- Neon 数据库副本：每小时执行一次 PostgreSQL 18 自定义格式导出/恢复，恢复过程使用单事务，目标仅允许 `ALSVID-Backup` 项目中的 `alsvid_backup` 数据库。
- Google Drive：每天北京时间首次成功的小时批次归档对象历史与加密数据库快照；若归档失败，下一小时自动重试，避免每小时上传完整数据库造成免费空间快速耗尽。
- **RPO 目标**：第一备份层（CX23 对象副本 / Neon 数据库副本）不超过 60 分钟。Google Drive 是每日异地归档，单独发生 CX23 与第一备份层同时损坏时，Drive 的恢复点可能落后最多约 24 小时。
- **RTO 目标**：4 小时；必须通过真实恢复演练后才能认定达到，当前代码部署不等于恢复能力已验收。

Neon 当前 `ALSVID-Backup` 项目为免费方案，项目分支容量上限为 1 GiB，PITR 历史保留上限为 6 小时。备份脚本默认把安全上限设为 966,367,641 字节（约 90%），超过就停止，不会尝试覆盖 Neon。CX23 对象同步前也会检查磁盘可用空间，并至少保留 5 GiB 系统空间。Neon 每小时刷新的是第一备份副本，若需要回滚到上一次副本，必须在 6 小时 PITR 窗口内操作；更长期的历史依赖 Google Drive 日归档。

### 2. CX23 备份配置

在受保护的 `/opt/alsvid/secrets/backup.env` 中按 [infra/cx23.backup.env.example](../../infra/cx23.backup.env.example) 配置：

- CX23 源库：`DATABASE_URL` 必须使用内部 `postgres` 服务、数据库 `alsvid` 和只读 `alsvid_backup` 角色。
- Neon：`ALSVID_NEON_BACKUP_URL` 必须指向专用项目 endpoint `ep-bitter-band-bgozh9nt.c-9.eu-central-1.aws.neon.tech`、数据库 `alsvid_backup` 和 `alsvid_backup` 角色；禁止指向开发库或正式库。
- 对象源：`ALSVID_OBJECT_SOURCE` 必须是正式 R2 桶，且与 Admin 正式配置的 `OBJECT_STORAGE_BUCKET` 完全一致。
- 本地对象副本和状态清单位于 Docker 持久卷 `backup_store`，Admin 只读挂载，备份容器写入。
- `ALSVID_BACKUP_RECIPIENT` 是 age 公钥；私钥只保存在操作员工作站，不得上传到 CX23 或 GitHub。

`/opt/alsvid/secrets/rclone.conf` 必须同时配置两个 remote：

- `[r2]`：Cloudflare R2 正式桶的只读访问密钥。
- `[gdrive]`：Google Drive OAuth remote，需在可信工作站完成 rclone OAuth 授权后，将完整配置安全复制到 CX23。配置中包含 token，禁止提交到 Git。

Google Drive remote 的 `root_folder_id` 固定指向已创建的 `ALSVID Backup` 文件夹；远程相对目录为：

- `gdrive:Objects`
- `gdrive:Database`

### 3. 定时任务与状态界面

`infra/systemd/alsvid-backup.timer` 每小时触发同一个批次任务；批次开始时生成一个北京时间版本号，并传给两条链路。每日 02:00 批次额外执行 Google Drive 归档。

备份结果以非敏感状态清单写入 `/var/lib/alsvid-backups/state.json`，Admin 通过只读接口展示真实状态、版本、时间、容量和校验结果。没有记录时必须显示“暂无记录”，不得用模拟成功状态填充。

### 4. 验证与恢复

- 数据库归档在上传 Google Drive 前生成 SHA-256 文件并回读校验。
- 对象文件在 CX23 与 Google Drive 完成同步后执行 rclone 单向完整性检查。
- 每月在隔离环境执行一次恢复演练，检查迁移版本、关键表、序列、对象引用和应用访问。
- 数据库归档可使用 [scripts/cx23/verify-backup.sh](./verify-backup.sh) 在操作员工作站验证；恢复到 CX23 时使用 [scripts/cx23/restore-via-ssh.sh](./restore-via-ssh.sh)。恢复脚本只允许恢复到经授权的空目标库，不会自动覆盖现有正式数据库。
- 对象文件恢复必须从 CX23 历史目录或 Google Drive 历史目录选定版本后单独恢复；不得将历史目录整体镜像回正式 R2。
- 恢复正式环境前，先在隔离环境验证，再安排维护窗口和人工确认。


---

## 五、磁盘防满（镜像清理 / 告警 / 健康降级）

旧版镜像按 digest 引用、不是 dangling，只清 dangling 永远删不掉，
会单调累积到磁盘满、数据库先受害。现在三层防护：

1. **部署后自动清理**：`deploy-release.sh` 发布成功后自动清理旧镜像，
   每仓库（admin/storefront/backup）保留最近四版（当前 + 3 回滚），
   容器引用与当前发布 digest 永不删。拉取前若磁盘 ≥90% 先清理腾地方，
   清理后仍 ≥98% 则在动运行中服务之前中止部署（旧版继续运行）。
   `prune-images.sh` 是同一策略的独立脚本，`alsvid-image-prune.timer`
   每天 04:00 UTC 兜底跑一次；`ALSVID_PRUNE_DRY_RUN=1` 可先看将删什么。
2. **磁盘告警**：`check-disk.sh` 每 15 分钟检查（≥80% 警告退出码 1，
   ≥90% 严重退出码 2，进 journal）。在 CX23 的
   `/opt/alsvid/secrets/disk-alert.env`（0600）配置
   `ALSVID_DISK_ALERT_WEBHOOK=<飞书/企业微信等机器人 webhook>` 后，
   警告/严重还会 POST JSON 告警，同级别 6 小时去重、升级立即发。
3. **健康降级**：`/api/health` 的 `disk` 字段带用量百分比与级别；
   ≥80% 时 `degraded:true`（业务仍可用），≥90% 时 `ok:false`、
   `/api/health/ready` 返回 503，存活探针仍 200，官网静态兜底不受影响。

注意：`deploy-release.sh` 在 CX23 上以受限命令 `/opt/alsvid/bin/deploy-release`
安装运行，更新仓库脚本后必须同步安装副本，部署后清理与拉取前守卫才生效；
systemd unit 与 `scripts/cx23/*.sh` 同理需同步到 `/opt/alsvid/` 并
`systemctl daemon-reload`。健康降级随 admin 镜像发布自动生效。

## 发布前只读核对

在仓库根目录运行 `node scripts/cx23/schema-report.mjs <变更前提交> <最近成功发布工作流的提交> [目标提交]`。默认检查 HEAD 的已提交内容，不包含工作区修改。输出摘要使用发布工作流中的 Git 树，包含 migrations 目录下的数据文件及 schema.sql。未提供的基线显示未知。

对于运费快照迁移 204，已获准访问目标库的管理员可以用只读账号执行 [check-quote-204.sql](check-quote-204.sql)。它只查询系统目录和迁移台账，不读取订单。台账缺失或权限不足时查询会报错，需单独核查。脚本对照 Git 提交中的 LF 文件内容计算的 SQL 摘要，该值不同于发布工作流的整个目录摘要。

| 结果 | 解释 |
| --- | --- |
| not_recorded | 没有台账记录，也未发现预期字段和约束。先核实迁移链及备份。 |
| missing_quotes_table | 基础报价表缺失，先确认数据库和初始化状态。 |
| history_mismatch | 记录的 SQL 摘要不同，需核查历史版本及换行符，不自动改写记录。 |
| manual_review | 字段、约束或台账不一致，停止自动处理，避免重复执行。 |
| checks_passed | SQL 摘要、可空 JSONB 字段、同名已验证检查约束均符合预期。仍需核对约束定义、业务验收与宿主机批准状态。 |

本地内存回归使用 `node --test scripts/test-order-shipping.cjs`，需要以 NODE_PATH 提供临时安装的 @electric-sql/pglite@0.3.14。该测试只使用合成数据，不连接远端。
