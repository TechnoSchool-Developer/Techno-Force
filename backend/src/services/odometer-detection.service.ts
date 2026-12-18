import sharp from 'sharp';

export interface OdometerDetectionResult {
  isOdometer: boolean;
  detectedKm: number | null;
  confidence: number;
  message: string;
  details?: {
    meanBrightness: number;
    stdDev: number;
    edgeRatio: number;
  };
}

/**
 * Self-hosted Odometer / Speedometer Photo Verification & Optional Digit OCR.
 * Uses sharp grayscale contrast & edge-density analysis to reject blank walls,
 * dark/covered lenses, or flat surfaces, and optionally uses Gemini Vision if
 * GEMINI_API_KEY is configured to read the numeric odometer KM reading.
 */
export async function detectOdometerPhoto(imageBuffer: Buffer): Promise<OdometerDetectionResult> {
  try {
    const { data, info } = await sharp(imageBuffer)
      .resize(320, 320, { fit: 'inside', withoutEnlargement: true })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pixels = new Uint8Array(data);
    const total = pixels.length;
    if (total === 0) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0,
        message: '❌ Odometer photo is empty. Please capture a clear live photo of your vehicle odometer.',
      };
    }

    let sum = 0;
    for (let i = 0; i < total; i++) sum += pixels[i];
    const mean = sum / total;

    let sqDiffSum = 0;
    for (let i = 0; i < total; i++) {
      const d = pixels[i] - mean;
      sqDiffSum += d * d;
    }
    const stdDev = Math.sqrt(sqDiffSum / total);

    // Measure horizontal + vertical high-contrast edge transitions (typical of gauges & digits)
    const w = info.width;
    const h = info.height;
    let edgeCount = 0;
    let comparisons = 0;
    for (let y = 0; y < h - 1; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < w - 1; x++) {
        const idx = rowOffset + x;
        const dx = Math.abs(pixels[idx] - pixels[idx + 1]);
        const dy = Math.abs(pixels[idx] - pixels[idx + w]);
        if (dx > 22 || dy > 22) edgeCount++;
        comparisons++;
      }
    }
    const edgeRatio = comparisons > 0 ? edgeCount / comparisons : 0;

    if (mean < 14) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0.1,
        message: '❌ Odometer Photo Too Dark: Camera appears covered or dark. Capture a clear lit odometer photo.',
        details: { meanBrightness: +mean.toFixed(1), stdDev: +stdDev.toFixed(1), edgeRatio: +edgeRatio.toFixed(3) },
      };
    }

    if (mean > 246 && stdDev < 12) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0.1,
        message: '❌ Odometer Photo Overexposed / Blank: Please focus clearly on the vehicle odometer meter.',
        details: { meanBrightness: +mean.toFixed(1), stdDev: +stdDev.toFixed(1), edgeRatio: +edgeRatio.toFixed(3) },
      };
    }

    if (stdDev < 14 || edgeRatio < 0.015) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0.2,
        message: '❌ Odometer Not Detected: Blank wall or flat surface detected. Capture a clear photo of your bike/car odometer.',
        details: { meanBrightness: +mean.toFixed(1), stdDev: +stdDev.toFixed(1), edgeRatio: +edgeRatio.toFixed(3) },
      };
    }

    // Optional OCR via Gemini Vision if GEMINI_API_KEY is available
    let detectedKm: number | null = null;
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const jpgBuf = await sharp(imageBuffer)
          .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 80 })
          .toBuffer();
        const b64 = jpgBuf.toString('base64');
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: 'Read the total odometer kilometer reading shown on this vehicle dashboard/odometer. Reply with ONLY the numeric value (e.g. 45210.5 or 12345). If unreadable, reply NONE.',
                    },
                    {
                      inline_data: {
                        mime_type: 'image/jpeg',
                        data: b64,
                      },
                    },
                  ],
                },
              ],
            }),
          }
        );
        if (resp.ok) {
          const json: any = await resp.json();
          const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          const match = rawText.match(/\d+(?:\.\d+)?/);
          if (match) {
            const parsed = parseFloat(match[0]);
            if (!isNaN(parsed) && parsed >= 0) {
              detectedKm = parsed;
            }
          }
        }
      } catch (_) {}
    }

    return {
      isOdometer: true,
      detectedKm,
      confidence: Math.min(0.99, +(0.6 + edgeRatio * 2).toFixed(2)),
      message: detectedKm !== null
        ? `✅ Odometer Verified & Detected: ${detectedKm} KM`
        : '✅ Odometer Photo Verified (Real meter contrast detected).',
      details: { meanBrightness: +mean.toFixed(1), stdDev: +stdDev.toFixed(1), edgeRatio: +edgeRatio.toFixed(3) },
    };
  } catch (err: any) {
    return {
      isOdometer: false,
      detectedKm: null,
      confidence: 0,
      message: `Odometer verification error: ${err?.message || 'Invalid image'}`,
    };
  }
}
