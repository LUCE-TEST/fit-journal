import { createWorker, type Worker } from 'tesseract.js';

export interface OcrProgress {
  status: string;
  progress: number;
}

let workerPromise: Promise<Worker> | null = null;
let activeProgressCallback: ((p: OcrProgress) => void) | null = null;

function mapStatusText(rawStatus: string): string {
  switch (rawStatus) {
    case 'loading tesseract core':
      return '正在加载离线 OCR 引擎...';
    case 'initializing tesseract':
      return '正在初始化引擎...';
    case 'loading language traineddata':
      return '首次加载中英文识别库（后续可离线）...';
    case 'initializing api':
      return '准备识别营养成分表...';
    case 'recognizing text':
      return '正在识别营养成分表文字...';
    default:
      return '正在处理图片...';
  }
}

async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('chi_sim+eng', 1, {
      logger: (m) => {
        if (activeProgressCallback) {
          activeProgressCallback({
            status: mapStatusText(m.status),
            progress: Math.round((m.progress ?? 0) * 100),
          });
        }
      },
    }).catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

/**
 * 纯本地离线识别包装袋营养成分表，零 API 费用。
 */
export async function recognizeNutritionText(
  imageSource: string,
  onProgress?: (progress: OcrProgress) => void
): Promise<string> {
  activeProgressCallback = onProgress ?? null;
  try {
    const worker = await getOcrWorker();
    const {
      data: { text },
    } = await worker.recognize(imageSource);
    return text;
  } finally {
    activeProgressCallback = null;
  }
}
