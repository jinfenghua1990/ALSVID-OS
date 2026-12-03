# ALSVID-OS

ALSVID V2 统一工作区，与 GitHub 仓库目录结构完全对齐。当前核心业务包含管理 API、管理后台和商城前台，支持「本地开发（Neon 测试库） → 同步 GitHub（Actions 构建 GHCR 镜像） → 部署 CX23（独立 PostgreSQL 18）」。

## 仓库结构

```
apps/admin-api/      Fastify 业务 API（端口 8089）与 SQL 迁移
apps/admin-web/      React 18 + Vite 管理后台（构建至 dist/ 由 8089 托管）
apps/storefront/     Next.js 16 商城前台（端口 8091）
database/            数据库 Schema 与迁移索引
infra/               CX23 / Docker / Nginx / PostgreSQL / Systemd 部署模板
scripts/             本地校验、启动与运维脚本（CX23 脚本在 scripts/cx23/）
docs/                项目与部署文档
.github/workflows/   GitHub CI 检查与 GHCR 镜像发布工作流
```

## 开发与部署主链路

| 阶段 | 服务/目标 | 数据源 / 镜像 | 说明 |
|---|---|---|---|
| 本地开发 | `apps/admin-api` (8089) + `apps/storefront` (8091) | Neon 测试库（或隔离分支） | `./start-local.sh` 启动 `18089/18091` 隔离自检；`npm run start:production` 走 Secret Manager / `ALSVID_SECRET_JSON` 连测试库 |
| 同步 GitHub | PR / `main` | `.github/workflows/v2-check.yml` & `cx23-publish-images.yml` | PR 跑静态、单测、构建与 Compose 检查；推送 `main` 自动构建 `linux/amd64` 镜像到 GHCR |
| 部署 CX23 | Docker Compose (`infra/docker-compose.cx23.yml`) | CX23 容器化 PostgreSQL 18 + R2 | 从 GHCR 拉取不可变镜像，空库按 `scripts/cx23/init-fresh-db.sh` 初始化与赋权后再启动 `--profile app` |

## 数据库与配置

- 基线 Schema 与迁移位于 `apps/admin-api/schema.sql` 与 `apps/admin-api/migrations/`（索引见 [database/README.md](database/README.md)）。
- 完整部署环境变量与 CX23 规范见 [docs/deployment-config.md](docs/deployment-config.md) 与 [scripts/cx23/README.md](scripts/cx23/README.md)。
- 真实密钥与密码文件**永不入库**：本地/测试通过 `.env.local` / `.env.test.local` / Secret Manager 注入，CX23 通过 `/opt/alsvid/secrets/` 注入。

## 验证命令

```sh
node scripts/verify-v2.mjs           # 本地静态语法、构建、前后端单测（无库）
./start-local.sh                     # 使用 .env.test.local 启动隔离测试 18089 / 18091
```
