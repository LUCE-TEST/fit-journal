#!/usr/bin/env bash
set -euo pipefail

NODE_VERSION="22.14.0"
APP_DIR="/opt/fit-journal"
DATA_DIR="/var/lib/fit-journal"
SERVICE_NAME="fit-journal"

echo "==> [1/5] 检查 Node.js >= 22 运行环境..."
NEED_NODE=1
if command -v node >/dev/null 2>&1; then
  MAJOR_VER="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
  if [ "${MAJOR_VER:-0}" -ge 22 ]; then
    NEED_NODE=0
    echo "    已安装 $(node -v)，跳过安装"
  fi
fi

if [ "$NEED_NODE" -eq 1 ]; then
  ARCH="$(uname -m)"
  if [ "$ARCH" = "aarch64" ] || [ "$ARCH" = "arm64" ]; then
    NODE_ARCH="arm64"
  else
    NODE_ARCH="x64"
  fi
  TAR_NAME="node-v${NODE_VERSION}-linux-${NODE_ARCH}.tar.xz"
  URL="https://npmmirror.com/mirrors/node/v${NODE_VERSION}/${TAR_NAME}"
  echo "    正在从国内镜像下载 Node.js v${NODE_VERSION} (${NODE_ARCH})..."
  apt-get update -y >/dev/null 2>&1 || true
  apt-get install -y curl xz-utils >/dev/null 2>&1 || true
  curl -fSL "$URL" -o "/tmp/${TAR_NAME}"
  rm -rf /usr/local/lib/nodejs
  mkdir -p /usr/local/lib/nodejs
  tar -xJf "/tmp/${TAR_NAME}" -C /usr/local/lib/nodejs
  ln -sf "/usr/local/lib/nodejs/node-v${NODE_VERSION}-linux-${NODE_ARCH}/bin/node" /usr/local/bin/node
  ln -sf "/usr/local/lib/nodejs/node-v${NODE_VERSION}-linux-${NODE_ARCH}/bin/npm" /usr/local/bin/npm
  rm -f "/tmp/${TAR_NAME}"
  echo "    Node.js 安装完成: $(/usr/local/bin/node -v)"
fi

NODE_BIN="$(command -v node)"

echo "==> [2/5] 初始化持久化数据目录 ${DATA_DIR}..."
mkdir -p "${DATA_DIR}/backups" "${DATA_DIR}/releases"
chmod 750 "${DATA_DIR}"
if [ -d "${APP_DIR}/release" ]; then
  cp -f "${APP_DIR}/release/"* "${DATA_DIR}/releases/" 2>/dev/null || true
fi

echo "==> [3/5] 写入 systemd 服务 /etc/systemd/system/${SERVICE_NAME}.service..."
cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=FitJournal 轻步健身服务 (Node.js + SQLite)
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
Environment=PORT=80
Environment=DATA_DIR=${DATA_DIR}
Environment=DIST_DIR=${APP_DIR}/dist
Environment=RELEASES_DIR=${DATA_DIR}/releases
EnvironmentFile=-${DATA_DIR}/vision.env
ExecStart=${NODE_BIN} ${APP_DIR}/server/index.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

echo "==> [4/5] 设置每日 03:00 自动 SQLite 备份任务..."
cat > /etc/cron.d/fit-journal-backup <<EOF
0 3 * * * root DATA_DIR=${DATA_DIR} ${NODE_BIN} ${APP_DIR}/server/backup.mjs >> /var/log/fit-journal-backup.log 2>&1
EOF
chmod 644 /etc/cron.d/fit-journal-backup

echo "==> [5/5] 启动并校验服务..."
systemctl daemon-reload
systemctl enable "${SERVICE_NAME}" >/dev/null
systemctl restart "${SERVICE_NAME}"
sleep 2

if curl -fsS http://127.0.0.1/api/health; then
  echo ""
  echo "✅ 轻步健身服务已在阿里云启动成功！"
else
  echo "❌ 服务健康检查失败，请查看日志: journalctl -u ${SERVICE_NAME} -n 50 --no-pager"
  exit 1
fi
