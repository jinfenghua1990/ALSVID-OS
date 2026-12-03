# ALSVID V2 发布到 Hetzner

1. 同步 Mac 活动目录中的业务改动到 ALSVID-OS。以通过检查的 main 提交作为发布版本。
2. 在 GitHub Actions 的 **Build ALSVID release images** 中选择 main 并运行。保存成功运行摘要中的两个镜像摘要引用及提交 SHA。
3. 在服务器用该提交的 `infra/docker-compose.v2-hetzner.yml`。把摘要中的两行写到服务器私有的 `/etc/alsvid/release.env`。如镜像需要认证，先用授予该包读取权限的凭证登录 GHCR。
4. 服务器上的 `/etc/alsvid/admin.env` 使用单行 `ALSVID_SECRET_JSON=<生产运行时 JSON>`。从已批准的生产秘密来源取值。保留数据库、R2、邮件等实际运行配置，移除已有的端口、站点地址和预览／刷新密钥等由 Compose 或共享文件提供的键，避免 bootstrap 中 JSON 覆盖新环境。将 `ALSVID_PREVIEW_SECRET` 放在 admin.env，至少 32 字节。将两个应用共用的 `ALSVID_REVALIDATE_TOKEN` 放在 `/etc/alsvid/shared.env`，至少 16 字节。三个文件权限设为 0600。
5. 从仓库根目录执行下列命令。启动检查查询现有数据库。若返回迁移未完成，先核对正式迁移记录。

```bash
docker compose --env-file /etc/alsvid/release.env -f infra/docker-compose.v2-hetzner.yml pull
docker compose --env-file /etc/alsvid/release.env -f infra/docker-compose.v2-hetzner.yml up -d --wait --wait-timeout 240
curl -fsS http://127.0.0.1:8089/api/health
curl -fsS -o /dev/null http://127.0.0.1:8091/de
```

宿主监听地址为 127.0.0.1。通过 SSH 隧道把 Mac 的 18089 和 18091 转发到宿主 8089 和 8091，验收管理后台、三语言首页和真实商品详情。验收通过后再配置正式入口及域名切换。此流程不会自动执行迁移或修改 DNS。
