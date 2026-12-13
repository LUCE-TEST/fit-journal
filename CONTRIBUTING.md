# 多人协作与版本管理指南 (Contributing Guide)

欢迎一起维护和迭代 **轻步健身 · FitJournal**！为保证多人并行开发代码不冲突、线上服务器稳定可用，请统一遵守以下协作与版本规范。

---

## 1. 本地开发环境启动

要求：**Node.js >= 22**

```bash
npm install
npm run test      # 运行全部前后端单元测试与集成测试
npm run build     # TypeScript 类型检查 + Vite/PWA 生产构建
npm run server    # (可选) 在 3001 端口启动本地 Node + SQLite 自建后端
npm run dev       # 启动前端开发服务器 (http://localhost:5173)
```

---

## 2. Git 分支管理规范

- **`main`**：主发布分支，始终保持可随时构建与上线状态。**禁止直接在 `main` 上做未测试的实验性提交。**
- **功能分支 (`feat/<名称>`)**：开发新功能时从最新 `main` 拉取，例如 `feat/strength-training`、`feat/dark-mode`。
- **修复分支 (`fix/<名称>`)**：修复 Bug 时拉取，例如 `fix/ocr-serving-unit`。
- **文档分支 (`docs/<名称>`)**：仅修改文档时使用，例如 `docs/update-readme`。

### 日常协作流程

```bash
git checkout main
git pull origin main
git checkout -b feat/your-feature

# 开发并完成自测后提交
npm run test && npm run build
git add .
git commit -m "feat: 简明描述本次改动"
git push -u origin feat/your-feature
```

然后在 GitHub 上发起 **Pull Request (PR)** 合入 `main`，待 CI 检查（`.github/workflows/ci.yml`）全绿后再合并。

---

## 3. 提交信息规范 (Conventional Commits)

请使用以下前缀保持提交历史清晰、便于生成更新日志：

- `feat:` 新增功能（对应次版本号 +1，如 `v1.1.0`）
- `fix:` 修复问题（对应修订号 +1，如 `v1.0.1`）
- `refactor:` 代码重构（不影响外部功能）
- `docs:` 文档与注释更新
- `test:` 补充或修正测试
- `chore:` 构建配置、依赖或脚本维护

---

## 4. 版本号与发布流程 (Release & Changelog)

版本号遵循 **语义化版本 `vMAJOR.MINOR.PATCH`**：

1. 在 `CHANGELOG.md` 的 `[Unreleased]` 下整理好本期所有更新内容，并将其定版为新版本号（如 `## [v1.1.0] - YYYY-MM-DD`）。
2. 同步更新 `package.json` 中的 `"version"` 字段并提交到 `main`。
3. 打上带附注的 Git Tag 并推送到 GitHub：
   ```bash
   git tag -a v1.1.0 -m "Release v1.1.0: 简述核心更新"
   git push origin v1.1.0
   ```
4. 在 GitHub 仓库页面打开 **Releases → Draft a new release**，选择新 Tag 并填入该版本的更新说明，发布正式 Release。
5. 如需同步更新到阿里云生产服务器：
   ```bash
   bash deploy/deploy-to-aliyun.sh <服务器IP>
   ```
   *(注：数据库位于 `/var/lib/fit-journal/fitjournal.db`，独立于 `/opt/fit-journal`，重复部署不会影响任何用户历史数据。)*

---

## 5. 邀请新协作者与密钥安全红线

- **添加成员**：仓库管理员打开 GitHub 仓库的 **Settings → Collaborators → Add people**，输入协作者的 GitHub 用户名或邮箱即可授权共同编辑。
- **安全红线**：
  - 严禁将 `.env.local`、`vision.env`、任何真实 API Key（百炼/智谱/Supabase）、SSH 私钥或 `.db` 数据库文件提交到 Git！
  - 所有敏感配置均通过服务器环境变量或本地未跟踪文件注入。
