# vivo 手机 + vivo WATCH GT 2 双向联动完整配置指南

针对 **vivo 手机 + vivo WATCH GT 2（BlueOS 3.0 · 432×514）**，本仓库已内置完整的双通道联动实现：

- **通道 A（立即可用 · 云端实时中继）**：手机端推送开始/暂停/重置计时到阿里云服务端（`http://60.205.57.113/api/watch/*`），手表伴侣通过蓝牙共享手机网络实时同步倒计时，并将光学心率传感器采样回传手机端显示与存入打卡记录。
- **通道 B（本地直连 · vivo 原生 `device-rpc.aar`）**：手机安装本仓库构建的安卓 APK 后，内置 `VivoWatchPlugin.java` 通过常驻运动倒计时通知即时镜像到手表；放入 vivo 开放平台授权的 `device-rpc.aar` 即可升级纯离线本地蓝牙 RPC。

---

## 第一步：安装 vivo WATCH GT 2 手表端伴侣（5 分钟）

1. 在电脑下载并安装官方 **蓝河 Studio（BlueOS Studio）**。
2. 打开 `watch-blueos/` 目录（已按 vivo WATCH GT 2 的 `432 × 514` 分辨率与 `BlueOS 3.0` API 编写完成，见 [manifest.json](../watch-blueos/src/manifest.json) 与 [Index 页面](../watch-blueos/src/pages/Index/index.ux)）。
3. 在手机端 **「vivo 健康」App → 我的 → 手表设置 → 开启手表调试模式**（或使用 BlueOS 开发者助手安装调试包），点击蓝河 Studio 的 **运行/安装** 将「轻步健身」安装到 vivo WATCH GT 2。
4. 在手机端打开 `http://60.205.57.113/` → **爬楼梯锻炼** → 点击 **「手表配对与安装」**，记下界面展示的 **6 位数字配对码**。
5. 打开手表上的「轻步健身」，点击右下角 **「更换配对」** 输入 6 位配对码即可完成绑定。

---

## 第二步：构建 vivo 手机端安卓原生 APK（可选 · 升级本地通知与 vivo RPC）

本仓库已在 `android/` 生成完整 Capacitor 安卓工程并内置 [VivoWatchPlugin.java](../android/app/src/main/java/com/fitjournal/app/watch/VivoWatchPlugin.java)。

1. 若希望 APK 直接连接阿里云生产后端，构建前先运行：
   ```bash
   VITE_API_BASE=http://60.205.57.113 npm run build
   npx cap sync android
   ```
2. 用 **Android Studio** 打开 `android/` 目录：
   - **直接打包（无需 vivo 审核）**：可直接编译生成 APK 安装到 vivo 手机，开始爬楼梯时手机端将自动在通知栏维护常驻倒计时（Chronometer），并通过「vivo 健康 → 消息通知」同步镜像到手表；心率仍通过云端实时中继回传。
   - **升级纯离线本地蓝牙 RPC（需要 vivo 开放平台权限）**：
     1. 访问 [vivo 开放平台](https://developer.vivo.com) 注册认证，申请 **vivo 智能终端设备 SDK** 权限，下载 `device-rpc.aar` 与分配的 `appid` / `encryStr`。
     2. 将 `device-rpc.aar` 放入 `android/app/libs/device-rpc.aar`。
     3. 在 `android/app/src/main/AndroidManifest.xml` 中取消 `com.vivo.health.appid` 与 `VIVO_ENCRY_STR` 注释并填入密钥，重新用 Android Studio 编译安装即可。
