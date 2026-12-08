import qrcode from 'qrcode-generator';

export interface QrSvgData {
  viewBoxSize: number;
  pathD: string;
}

/**
 * Encodes text into a 2D QR module matrix using offline zero-dependency qrcode-generator.
 */
export function generateQrMatrix(text: string): boolean[][] {
  if (!text) {
    throw new Error('متن کد QR نمی‌تواند خالی باشد.');
  }
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const count = qr.getModuleCount();
  const matrix: boolean[][] = [];
  for (let r = 0; r < count; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < count; c += 1) {
      row.push(qr.isDark(r, c));
    }
    matrix.push(row);
  }
  return matrix;
}

/**
 * Generates a compact SVG `<path d="...">` representation with a standard quiet zone.
 */
export function renderQrSvgData(text: string, quietZone = 4): QrSvgData {
  const matrix = generateQrMatrix(text);
  const size = matrix.length;
  const viewBoxSize = size + quietZone * 2;
  const parts: string[] = [];

  for (let r = 0; r < size; r += 1) {
    const y = r + quietZone;
    let c = 0;
    while (c < size) {
      if (!matrix[r][c]) {
        c += 1;
        continue;
      }
      const startX = c + quietZone;
      let run = 1;
      while (c + run < size && matrix[r][c + run]) {
        run += 1;
      }
      parts.push(`M${startX} ${y}h${run}v1h-${run}z`);
      c += run;
    }
  }

  return {
    viewBoxSize,
    pathD: parts.join(''),
  };
}

/**
 * Lazily decodes a QR payload from RGBA ImageData using jsQR so it stays split out of main bundle.
 */
export async function decodeQrFromImageData(imageData: ImageData): Promise<string | null> {
  const mod = await import('jsqr');
  const jsQR = mod.default;
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result?.data ?? null;
}

/**
 * Starts rear camera scanning via getUserMedia and returns a stop cleanup callback.
 */
export function startCameraQrScan(
  videoEl: HTMLVideoElement,
  canvasEl: HTMLCanvasElement,
  onDetected: (text: string) => void,
  onError: (message: string) => void,
): () => void {
  let active = true;
  let rafId = 0;
  let stream: MediaStream | null = null;
  let lastScanAt = 0;
  let decoding = false;

  const stop = (): void => {
    active = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      stream = null;
    }
    videoEl.srcObject = null;
  };

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    onError('این مرورگر از دسترسی دوربین پشتیبانی نمی‌کند؛ لینک دعوت را دستی جایگذاری کنید.');
    return stop;
  }

  const tick = (now: number): void => {
    if (!active) return;
    if (
      !decoding &&
      now - lastScanAt >= 150 &&
      videoEl.readyState >= 2 &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0
    ) {
      lastScanAt = now;
      decoding = true;
      canvasEl.width = videoEl.videoWidth;
      canvasEl.height = videoEl.videoHeight;
      const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
        const frame = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
        void decodeQrFromImageData(frame)
          .then((decoded) => {
            if (active && decoded) {
              stop();
              onDetected(decoded);
            }
          })
          .catch(() => {})
          .finally(() => {
            decoding = false;
          });
      } else {
        decoding = false;
      }
    }
    if (active) {
      rafId = requestAnimationFrame(tick);
    }
  };

  void navigator.mediaDevices
    .getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    })
    .then((mediaStream) => {
      if (!active) {
        for (const track of mediaStream.getTracks()) track.stop();
        return;
      }
      stream = mediaStream;
      videoEl.playsInline = true;
      videoEl.muted = true;
      videoEl.srcObject = mediaStream;
      return videoEl.play().then(() => {
        if (active) {
          rafId = requestAnimationFrame(tick);
        }
      });
    })
    .catch(() => {
      if (active) {
        stop();
        onError('دسترسی به دوربین تایید نشد؛ می‌توانید لینک دعوت را مستقیم جایگذاری کنید.');
      }
    });

  return stop;
}
