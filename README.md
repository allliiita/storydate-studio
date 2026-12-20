# StoryDate 互动故事制作台

故事卡 → 画风确认 → 角色定妆与设定图 → 场景设定图 → 分镜 → 剧情图 → 逐张验收 → 封面。

- 提示词原文：`src/lib/prompts/`（只含 MIT 仓库原文；改动与自写处均有标注）。
- 逐字校验：`node scripts/verify-prompts.mjs <规格书.md>`；`node scripts/extract-presets.mjs` / `extract-templates.mjs` 从规格书重新提取。
- 环境变量：`APP_PASSWORD`（登录密码）、`DEEPSEEK_API_KEY`（分镜草稿 / DNA 提取）、`BLOB_READ_WRITE_TOKEN`（Vercel Blob，连接存储后自动注入）、`GEMINI_API_KEY`（生图）。生图直接调用 Google Gemini API（`GEMINI_API_KEY`）。
- 本地免费走流程：`MOCK_IMAGES=1`（返回占位图，不调用模型；在 Vercel 上无效）。
