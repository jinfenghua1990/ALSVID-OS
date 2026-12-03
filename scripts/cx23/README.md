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

1. 本地使用 `apps/` 开发，在 Neon 测试库验证并通过 `node scripts/verify-v2.mjs`。
2. 提交并推送 GitHub，合入 `main` 后等待 `cx23-publish-images.yml` 输出新 `@sha256:...` 镜像摘要。
3. 在 CX23 更新 `/opt/alsvid/config/cx23.env` 中的新镜像摘要并执行 `docker compose ... pull`。
4. **若本次发布包含新增 SQL 迁移**：先在维护窗口跑迁移：
   ```sh
   sudo ALSVID_ALLOW_DB_MIGRATION=YES /opt/alsvid/scripts/cx23/migrate-db.sh /opt/alsvid/config/cx23.env
   ```
5. 重新启动应用容器：`docker compose ... --profile app up -d`。
6. 若需回退镜像，仅把 `cx23.env` 改回上一个摘要再 `up -d`（若含不兼容数据库结构变更，须另备兼容回退方案）。

---

## 四、加密备份与灾备恢复

- **日常加密备份**：[infra/systemd/alsvid-backup.service](../../infra/systemd/alsvid-backup.service) 与 `timer` 每日 02:00 UTC 触发 `alsvid_backup` 只读导出并经 `age` 公钥加密上传至 Cloudflare R2 + SHA-256 校对（私钥仅保存在操作员 Mac，永不上传 CX23）。
- **验证备份归档（操作员 Mac）**：使用 PostgreSQL 18（`export PATH="/opt/homebrew/opt/postgresql@18/bin:$PATH"`）运行 `scripts/cx23/verify-backup.sh` 解密并列出归档清单。
- **空库灾备恢复（操作员 Mac → CX23）**：临时把 CX23 `/opt/alsvid/secrets/restore.env` 的 `ALSVID_ALLOW_CX23_RESTORE` 改为 `YES`，在 Mac 配置本地 env 运行 `scripts/cx23/restore-via-ssh.sh` 流式恢复，完成后恢复门禁为 `no`。
- **宿主机巡检模板**：`infra/systemd/` 还包含 `alsvid-disk-check`（70/80/90%）、`alsvid-health-recovery`（仅重启无状态应用容器，PostgreSQL 异常只告警）和 `alsvid-image-prune`（仅清理 7 天以上 dangling 镜像，保留可回滚版本），按需接入监控告警后启用。
