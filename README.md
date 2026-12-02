# ALSVID-OS

ALSVID V2 本地源码中心。当前工作区包含管理 API、管理后台和商城前台；各应用仍可独立启动、独立部署。

## 仓库结构

```
server/           Fastify 业务 API（端口 8089）
client/           React 18 + Vite 管理后台（admin-web 为兼容软链接）
storefront/       Next.js 16 商城前台（端口 8091）
database/         数据库 Schema 与迁移文件索引
infra/            Docker / Nginx / GCP 部署配置模板（从 alsvid-v1 git 历史归档）
scripts/          运维与迁移脚本
docs/             项目文档
start.bat         Windows 本地启动脚本（来自 V2-main）
```

## 运行中的服务与源码对应关系

| 端口 | 服务 | 源码目录 | 技术栈 |
|------|------|----------|--------|
| 8089 | 业务 API | `server/` | Fastify 4 / Node.js / PostgreSQL |
| 8091 | 商城前台 | `storefront/` | Next.js 16 / React 19 |
| — | 管理后台 | `client/` | React 18 / Vite 5 |

## 数据库迁移

V2 迁移文件位于 `apps/admin-api/migrations/`，索引见 [数据库迁移清单](database/README.md)。

## 安全约定

- 真实密钥通过 Google Secret Manager 注入，运行时读取，**永不入库**。
- 各应用仅保留 `.env.example` 等不含真实值的模板。
- 如需新增环境变量，先更新对应 `.env.example`，再在部署环境配置真实值。

## 说明

仓库含历史备份目录；不要将备份当作当前源码。`scripts/verify-v2.mjs` 执行本地静态、单元及构建检查，不访问业务数据库、不执行迁移，也不代表生产或真实页面验收通过。
