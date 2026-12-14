# 多人协作与 GitHub 操作规范 (Contributing Guide)

欢迎一起维护和迭代 **轻步健身 · FitJournal**！为保证多人并行开发代码不冲突、线上服务器稳定、以及多端（Web / SQLite 后端 / Android APK / vivo WATCH GT 2）兼容不回退，请所有协作者严格遵守本规范。

---

## 一、GitHub 仓库权限与分支保护设置（管理员必配）

仓库维护者（`@1125019169-hue`）在组织仓库 `LUCE-TEST/fit-journal` 中邀请新成员加入前，建议完成以下一次配置：

1. **添加协作者与团队（Collaborators and teams）**：
   - 打开仓库 **Settings → Collaborators and teams → Add people / Add teams**。
   - 输入成员 GitHub 用户名或选择组织 Team，推荐授予 **`Write`** 权限（成员可创建功能分支与发起 PR，由管理员或 Code Owner 审核后合入 `main`）。
2. **保护 `main` 主分支（Branch Protection Rule）**：
   - 打开 **Settings → Branches → Add branch protection rule**，Branch name pattern 填 `main`，建议勾选：
     - `Require a pull request before merging`（禁止任何人绕过 PR 直接向 `main` 推送代码）
     - `Require approvals`（至少 1 位协作者 / `@1125019169-hue` 审核通过，已配置 `.github/CODEOWNERS`）
     - `Require status checks to pass before merging` → 选中 **`Test & Build (Node 22)`**（即 `.github/workflows/ci.yml` 中的 `npm run test` + `npm run build`）
     - 保持禁用 Force Push 与删除分支。
3. **Issue 分类标签建议**：
   - 提交 Bug 或需求时优先使用 [Issue 模板](.github/ISSUE_TEMPLATE/)，并按模块打标：`feat`、`bug`、`backend`、`android`、`watch-blueos`、`docs`。

---

## 二、新成员上手与标准 Git 协作流程

### 1. 首次拉取与本地自检

要求本机安装 **Node.js >= 22**（项目后端依赖原生 `node:sqlite`）：

```bash
git clone https://github.com/LUCE-TEST/fit-journal.git
cd fit-journal
npm ci
npm run test && npm run build
```

> 本地开发与双终端联调、Android JDK 21 打包及手表伴侣导入细节，请查阅 [团队开发与运维操作手册](docs/TEAM_OPERATIONS_GUIDE.md)。

### 2. 分支命名规范

所有开发都必须基于最新 `main` 拉取独立短分支，**一个 PR 只解决一件事**：

| 前缀 | 用途 | 示例 |
| :--- | :--- | :--- |
| `feat/` | 新增业务功能 | `feat/water-export-csv`、`feat/watch-ble-sync` |
| `fix/` | 修复缺陷 | `fix/ocr-serving-unit`、`fix/water-timezone` |
| `refactor/` | 重构或性能优化（不改变对外行为） | `refactor/diet-planner-cache` |
| `docs/` | 仅修改 README、操作手册或注释 | `docs/update-ops-guide` |
| `chore/` | 依赖升级、CI、构建脚本或配置 | `chore/bump-capacitor-deps` |

### 3. 日常开发、同步与发起 Pull Request

```bash
# 1. 每次切新分支前先同步最新 main
git checkout main
git pull origin main
git checkout -b feat/your-feature

# 2. 开发并在本地跑通全部测试与类型检查
npm run test && npm run build

# 3. 确认无误后按规范提交（严禁提交 .env.local、*.db、android/local.properties 等）
git status -s
git add <具体改动文件>
git commit -m "feat: 简明描述本次改动"

# 4. 如果远端 main 在你开发期间已有新提交，先变基解决冲突
git fetch origin
git rebase origin/main
npm run test && npm run build

# 5. 推送分支到 GitHub，并在网页端发起 PR
git push -u origin feat/your-feature
```

### 4. PR 审核与合并规则

1. 按 [PR 模板](.github/PULL_REQUEST_TEMPLATE.md) 勾选影响范围与自检项；若包含新功能、接口变更或破坏性改动，**必须同步更新 `CHANGELOG.md` 的 `[Unreleased]` 区块**。
2. 等待 GitHub Actions **`CI / Test & Build (Node 22)`** 全绿，且经过至少 1 位维护者 Review 通过后再合并。
3. 合并方式推荐 **Squash and merge**，保持 `main` 历史线性整洁；合并后请及时删除已合入的远端与本地功能分支。

---

## 三、提交信息规范 (Conventional Commits)

统一使用英文前缀 + 简洁中文或英文描述：

- `feat:` 新增功能（对应次版本号 +1，如 `v1.1.0`）
- `fix:` 修复问题（对应修订号 +1，如 `v1.0.1`）
- `refactor:` 代码重构（不影响外部功能）
- `docs:` 文档与注释更新
- `test:` 补充或修正单元测试 / 集成测试
- `chore:` 构建配置、依赖或脚本维护

---

## 四、业务与工程红线（Review 必查）

修改任何代码时，请勿破坏以下核心领域约束：

1. **饮食与食物库不变量**：
   - 食物类别严格限定三类：**`主食类` (`staple`) / `肉蛋类` (`meat_egg`) / `蔬菜类` (`vegetable`)**。
   - 智能配餐严格保持 **`① 主食吃够碳水 → ② 肉蛋类填充蛋白与脂肪 → ③ 蔬菜类适当补充`** 的优先级，且自动跳过每 100g 宏量营养素之和异常（> 105g）的条目。
   - **蒸米饭系数（`rice_water_ratio`）仅对生米有效**，严禁误作用到熟白米饭或非大米食材上。
2. **爬楼梯安全提示**：
   - 爬楼梯计时器正下方必须醒目展示 **`110 ~ 150 BPM`** 建议心率提示，不可删除或弱化。
3. **本地时区日期规范**：
   - 所有打卡日期键（饮食 / 喝水 / 运动 / 体重）必须使用基于本地时区的 `YYYY-MM-DD`（复用 `src/lib/date.ts`），**禁止使用 `new Date().toISOString().slice(0, 10)`**（UTC 时区会导致东八区早 8 点前日期错乱）。
4. **SQLite 生产库平滑迁移**：
   - 任何表结构字段新增都必须在 [`server/db.mjs`](server/db.mjs) 中使用 `PRAGMA table_info(<table>)` 检测后再幂等执行 `ALTER TABLE`，**严禁删表重建、覆盖 `/var/lib/fit-journal/fitjournal.db` 或在生产环境创建测试垃圾账号**。
5. **Android 构建工具链**：
   - 修改前端或原生插件后若要验证 Android APK，Gradle 8.11.1 必须使用 **JDK 21**，并在发布 Web 版前重新执行一次 `npm run build`（防止 `VITE_API_BASE` 写死影响同源 Web 部署）。

---

## 五、版本号管理与 GitHub Release 发版流程

版本号遵循 **语义化版本 `vMAJOR.MINOR.PATCH`**：

1. 在 [`CHANGELOG.md`](CHANGELOG.md) 中把 `## [Unreleased]` 下的条目归档到新版本标题（如 `## [v1.1.0] - YYYY-MM-DD`），并在文件顶部保留空的 `## [Unreleased]`。
2. 同步更新 [`package.json`](package.json) 的 `"version"` 字段，通过 PR 合入 `main`。
3. 拉取最新 `main` 后打上带附注的 Git Tag 并推送到 GitHub：
   ```bash
   git checkout main && git pull origin main
   git tag -a v1.1.0 -m "Release v1.1.0: 简述本版核心更新"
   git push origin v1.1.0
   ```
4. 在 GitHub 仓库打开 **Releases → Draft a new release**，选择新 Tag `v1.1.0`，从 `CHANGELOG.md` 复制更新说明并发布（如同步产出经过验证的安卓安装包，可按需作为 Release Asset 附件上传）。
5. 生产服务器上上线详见 [团队开发与运维操作手册 · 第六章](docs/TEAM_OPERATIONS_GUIDE.md)。

---

## 六、密钥与安全红线

- **绝对禁止提交到 Git 的文件**：
  - `.env`、`.env.local`、`vision.env`（包含阿里云百炼 / 智谱 / Supabase 等真实 Key）
  - 任何 SSH 私钥、服务器密码、数据库文件（`*.db` / `*.sqlite*`）
  - 本机 IDE 临时路径文件（`android/local.properties`、`android/.idea/`、Release 签名 `*.jks` / `*.keystore`）与 `release/*.apk`
- 若误将敏感信息写入某次提交，**立即轮换对应密钥**并联系仓库管理员处理历史记录，切勿仅靠新增一次删除提交草草了事。
