# 轻步健身 · vivo WATCH GT 2 手表伴侣 (BlueOS 3.0)

本目录为专为 **vivo WATCH GT 2**（2.07 英寸 `432 × 514` 方形 AMOLED · 蓝河操作系统 BlueOS 3.0）构建的完整可直开工程，已包含 `package.json`、`tsconfig.json`、`.preview.json`、`.ide/settings.json` 及 `114×114` 应用图标。

## 主要功能
- 接收手机「轻步健身」发起的 **爬楼梯倒计时 / 正计时**（支持开始、暂停、重置、结束震动同步）。
- 调用手表端 `@blueos.health.health` 光学心率传感器每秒采样，并将实时心率（BPM）回传至手机端界面展示与记录。
- 内置 `110 ~ 150 BPM` 心率区间指示，心率超过 `150 BPM` 或 30 分钟结束时手表自动短/长震动提醒。

## 直接打开运行（推荐）
1. 在 Mac 上打开 **BlueOS Studio（蓝河 Studio）**。
2. 选择 **打开工程 / Open Folder**，直接打开本工程（本机已同步一份纯英文路径工程到 `/Users/jj/BlueOSProjects/fit-journal-watch`）。
3. 请确认工程类型为 **应用（App）**，不要误选「表盘（Watchface）」模板，也不要把仓库根目录下的 React `src/` 覆盖进本目录。
4. 核对 [protocol.js](./src/common/protocol.js) 中的 `SERVER_BASE_URL` 指向云端地址（默认 `http://60.205.57.113`）。
5. 点击顶部 **编译 / 预览** 即可看到 `432×514` 方形手表表盘；连接 **vivo WATCH GT 2**（开启开发者调试）后即可打包 `.rpk` 安装到手表。
6. 在手机浏览器或 APK 中打开「爬楼梯锻炼」→「手表配对与安装」查看 **6 位配对码**，在手表端输入即可秒连！
