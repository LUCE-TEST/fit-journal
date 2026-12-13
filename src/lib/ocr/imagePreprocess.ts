export interface PreprocessOptions {
  rotateDeg?: 0 | 90 | 180 | 270;
  highContrast?: boolean;
  maxDimension?: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败，请换一张清晰照片重试'));
    img.src = src;
  });
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('无法读取图片文件'));
      }
    };
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

/**
 * 对食品包装袋营养成分表图片进行客户端预处理：
 * 1) 按长边缩放至最佳识别尺寸（默认 1600px），避免手机高像素原图卡顿
 * 2) 支持手动 90 度旋转修正竖拍横拍
 * 3) 可选灰度化 + 对比度拉伸，缓解铝箔反光或偏暗问题
 */
export async function preprocessNutritionImage(
  imageSrc: string,
  options: PreprocessOptions = {}
): Promise<string> {
  const { rotateDeg = 0, highContrast = true, maxDimension = 1600 } = options;
  const img = await loadImage(imageSrc);

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const scaledW = Math.max(1, Math.round(img.width * scale));
  const scaledH = Math.max(1, Math.round(img.height * scale));

  const swapped = rotateDeg === 90 || rotateDeg === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swapped ? scaledH : scaledW;
  canvas.height = swapped ? scaledW : scaledH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return imageSrc;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
  ctx.restore();

  if (highContrast) {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    const contrast = 1.45; // 适度增强文字与背景对比度
    const intercept = 128 * (1 - contrast);

    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const stretched = Math.max(0, Math.min(255, gray * contrast + intercept));
      data[i] = stretched;
      data[i + 1] = stretched;
      data[i + 2] = stretched;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}
