# Hetzner V2 运行候选方案（INF-P0 / CMS-P0）
本次仅提交代码与配置，不执行服务器操作、正式数据库迁移、DNS 切换或发布。旧 local-production Compose 使用历史 V1 镜像与端口，不作为 V2 生产宿主配置。
- 新配置 infra/docker-compose.v2-hetzner.yml：现有 V2 Dockerfile，8089/8091 只绑定宿主回环；容器互联通过 admin/storefront DNS；Nginx TLS 反代参考 infra/gateway/nginx-v2-hetzner.conf.example。
- 实际部署前确认服务器已授权、SSH 与防火墙、CPU/RAM/磁盘容量、当前正式流量和备份；2vCPU/4GB 宿主不宜同时进行大规模构建，建议独立构建后交付经验证镜像（本候选仍使用 build，未验证资源消耗）。
- 在宿主私有文件配置真实 Neon/R2 及共享预览/刷新密钥，不提交 GitHub；需核对现有邮件、支付、CDN、图片域名等运行变量后才能切换。本模板不是完整生产秘密配置。
- 先在隔离 Neon 测试库验证 compose 启动与迁移，正式数据库迁移须另行授权。生产健康检查要求既有迁移匹配，不启动时自动迁移。
- 核对实际源码路径、镜像 SHA、Nginx 证书、DNS、Cloudflare Full (strict)、缓存策略；保留旧运行环境与数据恢复方案。先验证公网双域名、匿名与登录权限、真实产品、R2、三语双端。不得因 /health 或 CI 单独宣称验收。
- 发布回调只接受已知标签，不跟随重定向，完整标签确认才返回 ok；公开页面实际变更、回滚、CDN 缓存和 30 秒目标需另测。公网反代禁止访问刷新入口，Admin 在容器内直接调用。
- 当前 SKU 生成器已规范 A1U/A1S 等历史车型段到 A1，保留旧码读取兼容；103 迁移只覆盖指定旧码。后续需只读核对真实产品/SKU/库存及旧码残留，禁止盲目重写历史 SKU。
