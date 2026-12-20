#!/usr/bin/env bash
set -euo pipefail

SERVER_IP="${1:-60.205.57.113}"
SERVER_USER="${2:-root}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ARCHIVE="/tmp/fit-journal-release.tar.gz"
SSH_KEY="$HOME/.ssh/id_ed25519_fitjournal_aliyun"
SSH_OPTS=(-o StrictHostKeyChecking=accept-new)
if [ -f "${SSH_KEY}" ]; then
  SSH_OPTS+=(-i "${SSH_KEY}")
fi

echo "==> [1/4] 本地构建前端静态产物 (dist/)..."
cd "${PROJECT_DIR}"
npm run build

echo "==> [2/4] 打包后端、前端、安装包与部署脚本..."
rm -f "${ARCHIVE}"
INCLUDE_PATHS=(dist server deploy/setup-server.sh)
if [ -f "${PROJECT_DIR}/release/fit-journal-latest.apk" ]; then
  INCLUDE_PATHS+=(release/fit-journal-latest.apk)
fi
if [ -f "${PROJECT_DIR}/release/version.json" ]; then
  INCLUDE_PATHS+=(release/version.json)
fi
COPYFILE_DISABLE=1 tar -czf "${ARCHIVE}" "${INCLUDE_PATHS[@]}"

echo "==> [3/4] 上传安装包到阿里云 ${SERVER_USER}@${SERVER_IP}（如未配置免密将提示输入服务器密码）..."
scp "${SSH_OPTS[@]}" "${ARCHIVE}" "${SERVER_USER}@${SERVER_IP}:/tmp/fit-journal-release.tar.gz"

echo "==> [4/4] 在服务器解压并启动服务..."
ssh "${SSH_OPTS[@]}" "${SERVER_USER}@${SERVER_IP}" bash -s <<'REMOTE'
set -euo pipefail
mkdir -p /opt/fit-journal
tar -xzf /tmp/fit-journal-release.tar.gz -C /opt/fit-journal
rm -f /tmp/fit-journal-release.tar.gz
bash /opt/fit-journal/deploy/setup-server.sh
REMOTE

rm -f "${ARCHIVE}"
echo ""
echo "=========================================================="
echo "🎉 部署完成！请确保阿里云安全组已放行 TCP 80 端口。"
echo "Mac / iPhone / 安卓（含 4G/5G 流量）均可直接访问："
echo "  👉 应用首页：http://${SERVER_IP}"
echo "  👉 APK 下载页：http://${SERVER_IP}/download"
echo "=========================================================="
