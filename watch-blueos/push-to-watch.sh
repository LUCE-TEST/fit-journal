#!/usr/bin/env bash
set -euo pipefail

# 轻步健身 · vivo WATCH GT 2 手表应用一键推送脚本
# 原理：通过 USB 连接已打开「USB 调试」且已配对 vivo WATCH GT 2 的 vivo 手机，
#      将 .rpk 推送到手机并调用 BlueOS Studio 官方「vivo 健康」广播自动安装到手表。

export PATH="$HOME/Library/Android/sdk/platform-tools:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_RPK="$SCRIPT_DIR/dist/watch-square/debug/com.fitjournal.watch.debug.1.0.0.rpk"
RPK_PATH="${1:-$DEFAULT_RPK}"
APP_LOADER="/Applications/BlueOS Studio.app/Contents/Resources/app/extensions/blueos-debugger/media/appLoader/appLoader.sh"

if ! command -v adb >/dev/null 2>&1; then
  echo "❌ 未找到 adb，请确认已安装 Android SDK Platform-Tools ($HOME/Library/Android/sdk/platform-tools)"
  exit 1
fi

if [ ! -f "$RPK_PATH" ]; then
  echo "❌ 找不到手表安装包: $RPK_PATH"
  echo "   请先在 BlueOS Studio 中编译，或执行:"
  echo "   node \"/Applications/BlueOS Studio.app/Contents/Resources/app/extensions/blueos-debugger/node_modules/blueos-pack/bin/index.js\" build --device-type watch-square"
  exit 1
fi

echo "==> 检查已连接的 vivo 手机..."
DEVICES="$(adb devices | awk 'NR>1 && $2=="device" {print $1}')"
if [ -z "$DEVICES" ]; then
  echo "❌ 未检测到已授权的手机设备！"
  echo "   请检查："
  echo "   1. 用数据线将 vivo 手机连接到 Mac（不要用仅充电线）"
  echo "   2. 手机开启「设置 → 系统管理 → 开发者选项 → USB 调试」"
  echo "   3. 在手机弹出的「允许 USB 调试吗？」窗口点「确定」"
  echo "   4. 确保手机已打开「vivo 健康」并与 vivo WATCH GT 2 蓝牙连接"
  exit 1
fi

echo "✅ 检测到设备: $DEVICES"
echo "==> 准备推送手表包: $RPK_PATH"

if [ -f "$APP_LOADER" ]; then
  bash "$APP_LOADER" "$RPK_PATH"
else
  RPK_NAME="$(basename "$RPK_PATH")"
  adb push "$RPK_PATH" /storage/emulated/0/Download/
  adb shell am broadcast -a com.vivo.health.debug.install.rpk \
    -n com.vivo.health/com.vivo.health.devices.watch.app.pc.WAppInstallReceiver \
    -e rpk_file_path "$RPK_NAME"
  echo "✅ 已推送并发送安装广播，请查看 vivo 手机与 WATCH GT 2 屏幕提示。"
fi
