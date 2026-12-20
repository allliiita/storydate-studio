# StoryDate 互动故事制作台

故事卡 → 画风确认 → 角色定妆与设定图 → 场景设定图 → 分镜 → 剧情图 → 逐张验收 → 封面。

- 提示词原文：`src/lib/prompts/`（只含 MIT 仓库原文；改动与自写处均有标注）。
- 逐字校验：`node scripts/verify-prompts.mjs <规格书.md>`；`node scripts/extract-presets.mjs` / `extract-templates.mjs` 从规格书重新提取。
- 环境变量：`APP_PASSWORD`（可选：设置后才需要登录）、`DEEPSEEK_API_KEY`（分镜草稿 / DNA 提取）、`BLOB_READ_WRITE_TOKEN`（Vercel Blob，连接存储后自动注入）、`GEMINI_API_KEY`（生图）。生图直接调用 Google Gemini API（`GEMINI_API_KEY`）。
- 本地免费走流程：`MOCK_IMAGES=1`（返回占位图，不调用模型；在 Vercel 上无效）。

## 给 agent 的接口
- 说明页：`/agents`；JSON：`GET /api`；可选值：`GET /api/catalog`。
- 所有修改：`POST /api/projects/{id}/action`（`{"type": ...}`），返回完整项目。进度与下一步：`GET /api/projects/{id}?view=status`。
- 并发：保存时用 Blob ETag（`ifMatch`）检测冲突，冲突时读取最新项目重放操作；付费调用结果在重放中复用（`paidCalls`），不会重复花钱。

## 存储布局
- `projects/{id}.json` 完整项目（`rev` 每次保存 +1）
- `meta/{id}.json` 首页用的摘要
- `images/{id}/{imageId}.{ext}` 原图（永不覆盖，CDN 永久缓存）
- `thumbs/{id}/{imageId}.webp` 480 宽缩略图（生成时顺便做；旧图首次访问时补做）
