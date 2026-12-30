-- 203: cms.js 早已按 site_page_versions.deleted_at / label 与
-- site_pages.published_label / draft_label 读写（版本软删、版本命名、发布标签），
-- 但 101 建表与后续迁移从未补这些列，schema 与代码脱节：素材详情的
-- isDesignFrozen 引用 deleted_at 时对所有素材报 42703。
-- 全部 IF NOT EXISTS：正式库若已手工补过列，本迁移为 no-op。
-- 注意迁移不随部署自动执行，需手工 db:migrate；素材详情修复不依赖本迁移。
BEGIN;
ALTER TABLE alsvid_v2.site_page_versions
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS label text CHECK (label IS NULL OR char_length(btrim(label)) BETWEEN 1 AND 80);
ALTER TABLE alsvid_v2.site_pages
  ADD COLUMN IF NOT EXISTS published_label text,
  ADD COLUMN IF NOT EXISTS draft_label text;
COMMIT;
