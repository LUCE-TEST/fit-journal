# 团队开发与运维操作手册 (Team Operations Guide)

本手册面向参与维护 **轻步健身 · FitJournal** 的研发与运维同学，涵盖本地全栈联调、数据库迁移、Android APK 打包、vivo WATCH GT 2 手表伴侣调试以及阿里云 ECS 生产部署的标准操作步骤。

> Git 分支协作、PR 规范、Commit 格式与业务红线请先阅读 [CONTRIBUTING.md](../CONTRIBUTING.md)。

---

## 一、模块架构与代码目录分工

| 目录 / 文件 | 负责范围 | 关键说明 |
| :--- | :--- | :--- |
| `src/features/diet/` | 今日饮食模块 | 体重公式、生米蒸饭系数、三阶段智能配餐、`AI 规划三餐菜谱` 弹窗 |
| `src/features/foods/` | 食物热量库 | 「我的饮食库」OCR 录入 + 「食物热量总库」83 项国标库与云端 CRUD |
| `src/features/water/` | 喝水提醒模块 | 饮水目标与时间表配置、浏览器提醒与原生推送桥接、7/30 天饮水柱状图 |
| `src/features/workout/` | 爬楼梯锻炼模块 | 跨页保活计时器、5 端结束提醒、vivo WATCH GT 2 心率曲线与配对卡 |
| `src/features/analytics/` | 统计分析模块 | 体重曲线 + 7 日均线、热量对比图、28 天爬楼梯热力日历与归因分析 |
| `src/lib/` | 领域纯算法与测试 | `diet/`、`formula/`、`ocr/`、`water/`、`workout/`、`analytics/`、`date.ts` |
| `src/services/` | 数据访问层 | `selfHostedClient.ts`（自建后端 REST 客户端）、`repository.ts` |
| `server/` | Node.js 22+ 后端 | `index.mjs`、`db.mjs`（WAL SQLite）、`auth.mjs`、`vision.mjs`、`recipePlanner.mjs`、`masterFoodsSeed.mjs`、`backup.mjs` |
| `android/` | Capacitor 7 安卓工程 | 原生插件：`MainActivity.java`、`VivoWatchPlugin.java`、`WaterReminderPlugin.java`、`WaterReminderReceiver.java` |
| `watch-blueos/` | 手表端 BlueOS 3.0 伴侣 | 仅保留纯源码 `src/`（`432×514` 适配 vivo WATCH GT 2），导入方式见第五章 |
| `deploy/` | 阿里云部署脚本 | `deploy-to-aliyun.sh`（一键打包上传）、`setup-server.sh`（systemd + 每日备份） |

---

## 二、本地全栈联调与测试指南

### 1. 双终端前后端联调

**终端 A（启动 Node + SQLite 后端，监听 `3001`）：**

```bash
# 如需在本地验证 AI 识图（OCR）与 AI 三餐菜谱规划，可临时注入百炼 Key（勿写入仓库）
export BAILIAN_API_KEY="你的测试Key"
npm run server
```

默认数据目录位于项目本地约定路径或通过 `DATA_DIR` 环境变量指定（例如 `DATA_DIR=/tmp/fit-journal-dev npm run server` 可避免污染工作区）。

**终端 B（启动 Vite 前端开发服务器，监听 `5173`）：**

```bash
npm run dev
```

打开浏览器访问 `http://localhost:5173` 即可调试前端；Vite 已按配置转发 `/api/*` 请求到本地后端。

### 2. 自动化测试与构建验证

提交代码或发 PR 前必须保证以下两条命令全部通过（与 GitHub Actions CI 完全一致）：

```bash
npm run test    # 运行 Vitest 全部前后端单元与集成测试
npm run build   # 执行 tsc -b 严格类型检查与 Vite PWA 生产构建
```

---

## 三、SQLite 数据库表结构与安全迁移规范

后端使用 Node 22 原生 `node:sqlite`（WAL 模式 + 外键级联），所有表定义位于 [`server/db.mjs`](../server/db.mjs)：

- `users`：账号基础信息（`scrypt` 密码哈希）
- `profiles`：体重目标、激活公式、每日爬楼梯目标、今日已选食材列表、饮水配置与总库初始化标记
- `diet_formulas`：营养素公式（含 `rice_water_ratio` 蒸米饭系数）
- `foods`：个人饮食库（`category` 限定 `staple` / `meat_egg` / `vegetable`）
- `master_foods`：每账号独立可编辑的 83 项参考总库
- `meal_logs` / `workout_logs` / `weight_logs` / `water_logs`：四大日常打卡日志
- `user_vision_settings`：个人自定义视觉大模型配置
- `watch_links`：6 位配对码、计时器同步状态与光学心率采样缓存

### 新增字段标准迁移模板

**严禁删表或手工修改生产 `.db` 文件**。新增列必须在 `openDatabase()` 内使用 `PRAGMA table_info(...)` 判断后幂等追加：

```js
const cols = db.prepare('PRAGMA table_info(your_table)').all();
if (!cols.some((c) => c.name === 'new_column')) {
  db.exec('ALTER TABLE your_table ADD COLUMN new_column TEXT NOT NULL DEFAULT "";');
}
```

---

## 四、Android 原生 APK 编译与调试规范（Capacitor 7）

### 1. 关键前置条件：JDK 21 与本地配置

- `android/` 工程使用 Gradle `8.11.1`，**必须使用 JDK 21 编译**。
- 如果本机安装了 Android Studio 2026+（自带 Java 25），请勿直接用默认 Java 25 运行 Gradle，否则会报 `Unsupported class file major version 69`。
- 请在本机 `android/local.properties`（已被 `.gitignore` 忽略，切勿提交）中配置你的本地 Android SDK 路径，例如：
  ```properties
  sdk.dir=/Users/<你的用户名>/Library/Android/sdk
  ```

### 2. 标准编译步骤

```bash
# 1. 构建指向生产后端的前端产物并同步到 android 工程
npm run build:android

# 2. 使用 JDK 21 编译 Debug APK
cd android
JAVA_HOME="/Users/jj/Library/Java/JavaVirtualMachines/jbr-21.0.11/Contents/Home" \
ANDROID_HOME="/Users/jj/Library/Android/sdk" \
./gradlew assembleDebug
```

> 请将上方 `JAVA_HOME` 和 `ANDROID_HOME` 替换为协作者自己电脑的实际 JDK 21 与 Android SDK 路径。

产物位于 `android/app/build/outputs/apk/debug/app-debug.apk`，可通过 USB 调试直装验证：

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

> **重要提醒**：`npm run build:android` 会在 `dist/` 中写入 `VITE_API_BASE=http://60.205.57.113`。如果你随后要在本地打包纯 Web 部署版本，请务必再运行一次普通 `npm run build` 恢复相对 `/api` 同源请求路径。

---

## 五、vivo WATCH GT 2（BlueOS 3.0）伴侣开发规范

- [`watch-blueos/`](../watch-blueos/README.md) 仅存放纯源码 `src/` 与说明文档，刻意不锁定具体 IDE 版本的 `package.json`：
  1. 在 **蓝河 Studio（BlueOS Studio）** 中新建一个目标设备为手表（方形 `432×514`、`designWidth: 432`）、包名为 `com.fitjournal.watch` 的新工程。
  2. 用本仓库 `watch-blueos/src/` 覆盖新建工程中的 `src/`（保留新建工程的 `package.json`）。
  3. 确认 `src/common/protocol.js` 中的 `SERVER_BASE_URL` 指向目标后端地址，并在 Studio 中点击「安装依赖 → 重新启动编译」，即可在 `432×514` 模拟器或真机预览联调。
- 如需升级本地离线蓝牙通道（`device-rpc.aar`），详见 [vivo WATCH GT 2 联动指南](VIVO_WATCH_GT2_GUIDE.md)。

---

## 六、阿里云 ECS 生产部署、巡检与故障排查

### 1. 一键部署（合并 PR 至 `main` 后）

```bash
git checkout main && git pull origin main
npm run test && npm run build
bash deploy/deploy-to-aliyun.sh <服务器公网IP>
```

[`deploy/deploy-to-aliyun.sh`](../deploy/deploy-to-aliyun.sh) 会自动构建 `dist/`，把 `dist`、`server`、`deploy/setup-server.sh` 上传至 `/opt/fit-journal` 并重启 `fit-journal.service`。

### 2. 生产数据安全与持久化目录

- 代码目录：`/opt/fit-journal`（每次部署可安全覆盖）
- 数据与密钥目录：`/var/lib/fit-journal`（独立于代码目录，**重复部署绝不丢失任何用户数据**）
  - SQLite 主库：`/var/lib/fit-journal/fitjournal.db`
  - 每日 `03:00` 自动热备份：`/var/lib/fit-journal/backups/`（保留最近 14 天）
  - 视觉/菜谱模型密钥：`/var/lib/fit-journal/vision.env`（由 `systemd` 通过 `EnvironmentFile` 注入，绝不入库）

### 3. 上线后必做健康检查

```bash
# 验证后端存活与自建模式
curl -fsS http://<服务器公网IP>/api/health
# 预期返回：{"ok":true,"mode":"selfhosted"}

# 登录服务器查看服务日志（如遇异常）
journalctl -u fit-journal -n 100 --no-pager
```

---

## 七、提交 PR 前 5 项自检清单

1. `npm run test` 全绿，且新业务逻辑已补充对应单元测试。
2. `npm run build` 无 TypeScript 报错或打包警告异常。
3. 未修改任何不该入库的本地配置（`git status -s` 中不含 `.env.local`、`*.db`、`android/local.properties`、`android/.idea/`）。
4. 若新增了数据库字段，已在 `server/db.mjs` 使用 `PRAGMA table_info(...)` 实现幂等兼容迁移。
5. 若面向用户新增功能或调整接口，已在 `CHANGELOG.md` 的 `[Unreleased]` 中补齐记录。
