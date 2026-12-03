# 数据库 Schema 与迁移索引

ALSVID 各实现独立维护数据库迁移，未做跨实现合并（避免破坏现有调用关系）。以下是本次归集的迁移文件清单：

| 实现 | 迁移目录 | 数量 | 说明 |
|------|----------|------|------|
| V2 运行版本（admin-api, 8089） | `apps/admin-api/migrations/` | 202 个 SQL（`001`–`201`） | 当前实际运行的业务 API 迁移（含 `138/139/140/162/179` 并列编号） |
| V2 基线 Schema | `apps/admin-api/schema.sql` | 1 个文件 | 基础表结构；新建库先跑 `db:init` 再跑 `db:migrate` 补齐全部增量与字典基线 |
| ALSVID-V1.0 | `apps/alsvid-v1/packages/database/migrations/` | 71 个 SQL | 历史保留目录（非当前 V2 主链路） |
| ALSVID-Next | `apps/alsvid-next/packages/database/migrations/` | 19 个 SQL | 历史保留目录（非当前 V2 主链路） |

`apps/admin-api/migrations/data/` 中的 `explore-pages.json` 与 `legal-pages.json` 为页面 seed 数据（非客户个人信息），供 `seed-legal-pages.mjs` 等脚本使用，已一并保留。

## 环境与角色约定

- **本地开发 / 测试库（Neon）**：可通过 Secret Manager、`ALSVID_SECRET_JSON` 或 `.env.test.local` 注入连接串；不得提交真实凭证。
- **生产新库（CX23 PostgreSQL 18）**：使用独立角色分离——`alsvid_owner` 负责建库建表与执行 `db:init` / `db:migrate`（见 `scripts/cx23/init-fresh-db.sh`），`alsvid_app` 供 8089 API 运行时使用，`alsvid_backup` 仅用于只读加密备份。
