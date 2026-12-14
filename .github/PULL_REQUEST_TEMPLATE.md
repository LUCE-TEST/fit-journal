## 变更类型
- [ ] `feat` 新功能
- [ ] `fix` 缺陷修复
- [ ] `refactor` 重构优化
- [ ] `docs` 文档更新
- [ ] `chore` 构建/配置/CI 调整

## 影响端范围
- [ ] Web / PWA 前端 (`src/`)
- [ ] 自建 Node + SQLite 后端 (`server/`)
- [ ] 原生 Android APK (`android/`)
- [ ] vivo WATCH GT 2 手表端 (`watch-blueos/`)
- [ ] 文档与部署配置 (`docs/` / `deploy/` / `.github/`)

## 变更说明
<!-- 请简要描述本次修改的目的、涉及模块与验证方式 -->

## 关联 Issue
<!-- 如有对应 Issue 请填写，如 Closes #12 -->

## 合并前自检（CI 必过项）
- [ ] 本地已通过 `npm run test`（如新增逻辑已补充单测）
- [ ] 本地已通过 `npm run build`（无 TypeScript 报错）
- [ ] 日期处理已统一使用本地时区 `YYYY-MM-DD`（未使用 `toISOString().slice(0, 10)`）
- [ ] 如涉及 SQLite 字段变更，已在 `server/db.mjs` 通过 `PRAGMA table_info` 做幂等迁移
- [ ] 确认未提交任何真实 API Key、`.env.local`、`*.db`、`android/local.properties` 或 `android/.idea/`
- [ ] 如涉及功能或接口变更，已同步更新 `CHANGELOG.md` 的 `[Unreleased]` 区域
