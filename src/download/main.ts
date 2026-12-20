import QRCode from 'qrcode';
import '../index.css';

interface VersionResponse {
  versionCode: number;
  versionName: string;
  releasedAt: string;
  changelog: string[];
  apkAvailable: boolean;
  sizeBytes: number;
  sha256?: string;
  downloadUrl: string;
}

function formatSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '未知大小';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderInAppHint(): void {
  const ua = navigator.userAgent || '';
  if (/MicroMessenger|QQ\//i.test(ua)) {
    const banner = document.getElementById('inapp-banner');
    banner?.classList.remove('hidden');
  }
}

async function renderQrCode(): Promise<void> {
  const url = window.location.href;
  const urlText = document.getElementById('page-url-text');
  if (urlText) {
    urlText.textContent = url;
  }
  const qrImg = document.getElementById('qr-image') as HTMLImageElement | null;
  if (!qrImg) return;
  try {
    const dataUrl = await QRCode.toDataURL(url, {
      width: 384,
      margin: 1,
      color: {
        dark: '#2D2823',
        light: '#FFFFFF',
      },
    });
    qrImg.src = dataUrl;
  } catch {
    qrImg.alt = '二维码生成失败，请直接复制上方网址打开';
  }
}

async function loadVersionMeta(): Promise<void> {
  const versionBadge = document.getElementById('version-badge');
  const sizeBadge = document.getElementById('size-badge');
  const dateBadge = document.getElementById('date-badge');
  const changelogList = document.getElementById('changelog-list');
  const downloadBtn = document.getElementById('download-btn') as HTMLAnchorElement | null;
  const downloadBtnLabel = document.getElementById('download-btn-label');
  const availabilityNote = document.getElementById('availability-note');
  const shaBox = document.getElementById('sha256-box');
  const shaText = document.getElementById('sha256-text');

  try {
    const res = await fetch('/api/app/version', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const info = (await res.json()) as VersionResponse;

    if (versionBadge) {
      versionBadge.textContent = `最新版本 v${info.versionName} (${info.versionCode})`;
    }
    if (sizeBadge) {
      sizeBadge.textContent = info.apkAvailable
        ? `大小 ${formatSizeMb(info.sizeBytes)}`
        : '安装包待上传';
    }
    if (dateBadge) {
      dateBadge.textContent = `发布日期 ${info.releasedAt}`;
    }
    if (changelogList) {
      changelogList.innerHTML = '';
      const items =
        Array.isArray(info.changelog) && info.changelog.length > 0
          ? info.changelog
          : ['常规性能与体验优化'];
      for (const line of items) {
        const li = document.createElement('li');
        li.className = 'flex items-start gap-2';
        const dot = document.createElement('span');
        dot.className = 'mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#5C7C5E]';
        const text = document.createElement('span');
        text.textContent = line;
        li.append(dot, text);
        changelogList.appendChild(li);
      }
    }

    if (downloadBtn) {
      downloadBtn.href = info.downloadUrl || '/downloads/fit-journal-latest.apk';
      if (info.apkAvailable) {
        downloadBtn.classList.remove('pointer-events-none', 'opacity-50');
        if (downloadBtnLabel) {
          downloadBtnLabel.textContent = `立即下载 v${info.versionName} (.apk)`;
        }
        availabilityNote?.classList.add('hidden');
      } else {
        downloadBtn.classList.add('pointer-events-none', 'opacity-50');
        downloadBtn.setAttribute('aria-disabled', 'true');
        if (downloadBtnLabel) {
          downloadBtnLabel.textContent = '安装包暂未发布';
        }
        availabilityNote?.classList.remove('hidden');
      }
    }

    if (info.sha256 && shaBox && shaText) {
      shaText.textContent = info.sha256;
      shaBox.classList.remove('hidden');
    }
  } catch {
    if (versionBadge) {
      versionBadge.textContent = '无法获取版本信息';
    }
    if (sizeBadge) {
      sizeBadge.textContent = '网络异常';
    }
    if (dateBadge) {
      dateBadge.textContent = '请刷新重试';
    }
    if (availabilityNote) {
      availabilityNote.textContent = '读取服务器版本接口失败，请稍后刷新页面或直接使用网页版。';
      availabilityNote.classList.remove('hidden');
    }
  }
}

renderInAppHint();
void renderQrCode();
void loadVersionMeta();
