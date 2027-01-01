# ALSVID-OS 代码与功能排查（2027-01-01）

以 GitHub main 的 cc4ec46 为集成基线。范围为 admin-api、admin-web、storefront 和校验脚本。未变更数据库、线上配置、Muse 分支或部署。文件明细以 git diff --name-status cc4ec46...HEAD 为准。

## 本轮验证和修复

- 75c4991 修复购物袋和访客申请恢复、跨平台测试。目录 404/410 保留可删除行，5xx 和限流保留重试。多个失效行可一次移除。多币种显式提示。数量未保存时禁止直接从确认页提交。已确认的价格冲突通过 CART_CHANGED 返回核对流程，未知结果保留申请编号和令牌。查回申请后仅清除与提交内容一致的购物袋。
- 本报告所在提交修复 cc4ec46 在本地出现的服务页 FAQ 类型错误和 SEO 回归。保留已发布商品查询、服务异常与 404 区分、首页四车型过滤和懒加载。正式首页使用一组 H02，结构化数据仅列出四款中查到的已发布车型。列表价格库存缓存设为 15 秒，失败立即释放，加入时再校验。
- CMS 发布与直接回滚共用服务端内容、法律链接及素材校验。模拟事务验证无效回滚不新增版本、不记成功审计、不刷新缓存，有效回滚新增快照。公开 pages/public 与 product-template 的草稿及版本权限保留，未增加发布审批。

## 验证证据与边界

- Node 22.23.4。node scripts/verify-v2.mjs --install 完成三端依赖安装，Windows WSL 无发行版，随后按目录独立验证。MinGit sh -n 对 19 个 LF 格式脚本做语法验证，Python compile 检查状态脚本。Linux fcntl 状态写入和 Docker 镜像以独立 CI 结果为准。
- apps/admin-web 执行 npm run build、npm test，94 项通过。构建提示 grapesjs-vendor 压缩前约 1.15 MB，需用编辑器首开与普通后台页实际请求决定是否拆分。
- apps/storefront 执行 node node_modules/typescript/bin/tsc --noEmit、npm run build、node --experimental-strip-types --test test/*.test.mjs src/lib/*.test.mjs，154 项通过。默认校验增加 src 中原来遗漏的 11 项测试。
- apps/admin-api 执行 npm test，无库 361 项通过。未配置 TEST_DATABASE_URL，另外 27 个测试文件未运行。
- 本地生产构建用 Chrome 模拟接口测试 de/en/zh，宽度 390 和 1440。六组均检查首页兜底单一 H1、单一 H02、四车型，购物袋移除下架行、改量后删除、价格冲突、提交结果未知、刷新查回及凭证状态清理。未使用真实账户、真实商品或支付渠道。

## 后续功能优先级

| 优先级 | 状态和证据 | 下次验收 |
| --- | --- | --- |
| 高 | shipping-rate-templates.js 仅在 preview 调用 calculateShipping，storefront-orders.js 的 quote 读取管理员输入，allocate 在接受报价后预占 | 确认报价和预占的业务时点。用隔离库测试同仓、多仓、缺规则、地址变化、虚拟服务和库存竞争，保存运费快照，避免默认零运费 |
| 高 | 访客本地购物袋在登录时先 PUT 合并，再读取商品。storefront-cart.js 会拒绝不可用 SKU。超限或失效时可能在合并前中断 | 增加合并冲突界面，允许明确舍弃失效行，失败保留访客内容。验证跨设备 revision 冲突及重复登录 |
| 高 | 公开申请流程为询价。仓库已有支付适配和意图恢复代码，未验证真实渠道闭环 | 沙箱核对金额币种、重复通知、退款、订单及库存一致性。赠品资格和虚拟权益另验 |
| 中 | UnifiedDesignWorkspace 和独立编辑器已有 H/L/P 入口，cms.js 已分开读取 performanceSpecs 和 masterSpecs | 以真实 SKU 和素材逐模块验证三语言两尺寸，核对 0、false、缺失值、发布后缓存失败提示和历史恢复 |
| 中 | 商品列表仍依赖浏览器端报价与库存请求。源码断言类测试较多 | 将本地浏览器场景加入可重复 CI，增加接口故障、慢网、选配切换和预览不输出公开结构化数据验证 |

上述结果不覆盖所有后台业务、真实数据库集成、生产备份恢复或部署验收。
