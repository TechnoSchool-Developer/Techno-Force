import sharp from 'sharp';
import { createWorker, Worker } from 'tesseract.js';

export interface OdometerDetectionResult {
  isOdometer: boolean;
  detectedKm: number | null;
  confidence: number;
  message: string;
  details?: {
    meanBrightness: number;
    stdDev: number;
    edgeRatio: number;
    blueGlowRatio?: number;
    moireScore?: number;
    minRequired?: number;
    ocrTokens?: number;
    ocrKeywords?: string[];
    ocrConfidence?: number;
    ocrPass?: string;
  };
}

let ocrWorkerPromise: Promise<Worker> | null = null;
async function getOcrWorker(): Promise<Worker> {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const worker = await createWorker('eng');
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789.abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ/ ',
      });
      return worker;
    })().catch((err) => {
      ocrWorkerPromise = null;
      throw err;
    });
  }
  return ocrWorkerPromise;
}

const METER_KEYWORDS_RE = /\b(km\/h|kmph|kmh|km|odo|odometer|trip|mph|rpm|x1000|abs|efi|eco|pwr|fuel|avg|range|gear)\b/gi;
const SPEEDO_VALUES = new Set(['0', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100', '110', '120', '140', '160', '180', '200', '220', '240']);

interface OcrSignal {
  confidence: number;
  numericTokens: string[];
  keywords: string[];
  detectedKm: number | null;
  hasLongKmNumber: boolean;
  speedoDialMatches: number;
  bestNumericConf: number;
}

function analyzeOcrResult(text: string, words: Array<{ text: string; confidence: number }>): OcrSignal {
  const safeText = (text || '').replace(/[\r\n]+/g, ' ');
  const kwMatches = safeText.match(METER_KEYWORDS_RE) || [];
  const keywords = Array.from(new Set(kwMatches.map((k) => k.toLowerCase())));

  const numericTokens: string[] = [];
  let bestNumericConf = 0;
  let hasLongKmNumber = false;
  let speedoDialMatches = 0;
  let detectedKm: number | null = null;
  let bestKmScore = -1;

  for (const w of words || []) {
    const raw = (w.text || '').trim().replace(/^[^0-9]+|[^0-9.]+$/g, '');
    const conf = typeof w.confidence === 'number' ? w.confidence : 0;
    if (!raw || conf < 32) continue;

    // Must be purely digits or a single decimal number (e.g. 45210, 67.8, 120)
    if (/^\d+(\.\d{1,2})?$/.test(raw)) {
      const digitsOnly = raw.replace('.', '');
      if (digitsOnly.length >= 2 && digitsOnly.length <= 7) {
        numericTokens.push(raw);
        if (conf > bestNumericConf) bestNumericConf = conf;
        if (SPEEDO_VALUES.has(raw)) speedoDialMatches++;

        const isDecimal = raw.includes('.');
        const isLong = digitsOnly.length >= 3 || isDecimal;
        if (isLong && conf >= 38) {
          hasLongKmNumber = true;
          const val = parseFloat(raw);
          if (!isNaN(val) && val > 0 && val < 999999) {
            const score = (digitsOnly.length >= 4 ? 20 : 0) + (isDecimal ? 10 : 0) + conf;
            if (score > bestKmScore) {
              bestKmScore = score;
              detectedKm = val;
            }
          }
        }
      } else if (raw === '0' && conf >= 60) {
        speedoDialMatches++;
      }
    }
  }

  return {
    confidence: bestNumericConf,
    numericTokens,
    keywords,
    detectedKm,
    hasLongKmNumber,
    speedoDialMatches,
    bestNumericConf,
  };
}

function extractWordsFromTesseract(res: any): Array<{ text: string; confidence: number }> {
  const data = res?.data;
  if (!data) return [];

  // 1. Direct words array (Tesseract v4/v5)
  if (Array.isArray(data.words) && data.words.length > 0) {
    return data.words.map((w: any) => ({ text: w.text || '', confidence: typeof w.confidence === 'number' ? w.confidence : 0 }));
  }

  // 2. Nested blocks -> paragraphs -> lines -> words (Tesseract v6/v7)
  const nested: Array<{ text: string; confidence: number }> = [];
  if (Array.isArray(data.blocks)) {
    for (const block of data.blocks) {
      for (const para of block?.paragraphs || []) {
        for (const line of para?.lines || []) {
          for (const w of line?.words || []) {
            nested.push({ text: w.text || '', confidence: typeof w.confidence === 'number' ? w.confidence : 0 });
          }
        }
      }
    }
  }
  if (nested.length > 0) return nested;

  // 3. Fallback: tokenize raw text using overall OCR confidence
  const fallbackConf = typeof data.confidence === 'number' ? data.confidence : 0;
  const rawTokens = String(data.text || '').split(/\s+/).filter(Boolean);
  return rawTokens.map((t) => ({ text: t, confidence: fallbackConf }));
}

function scoreOcrSignal(sig: OcrSignal, stdDev: number, edgeRatio: number): number {
  const ocrScore = Math.min(1, sig.bestNumericConf / 80);
  let structureScore = 0;
  if (sig.hasLongKmNumber) structureScore += 0.45;
  if (sig.numericTokens.length >= 3) structureScore += 0.35;
  else if (sig.numericTokens.length >= 2) structureScore += 0.25;
  if (sig.keywords.length >= 2) structureScore += 0.35;
  else if (sig.keywords.length >= 1) structureScore += 0.25;
  if (sig.speedoDialMatches >= 2) structureScore += 0.20;
  structureScore = Math.min(1, structureScore);

  const visualScore = Math.min(1, 0.5 * (stdDev / 55) + 0.5 * (edgeRatio / 0.14));
  return +(0.45 * ocrScore + 0.4 * structureScore + 0.15 * visualScore).toFixed(3);
}

/**
 * Self-hosted Odometer / Speedometer Live Photo Verification & Anti-Malpractice Engine.
 * - Requires at least 55% (configurable 50%–60% via ODOMETER_MIN_CONFIDENCE) real-odometer confidence.
 * - Rejects blank walls, covered/dark lenses, flat surfaces, and random non-meter objects (earphones,
 *   hands, desks, food, etc.) by requiring real odometer digits / meter labels via OCR (tesseract.js)
 *   or Gemini Vision (when GEMINI_API_KEY is configured).
 * - Blocks suspected phone/laptop screen re-captures (excessive blue backlit glow or moiré pixel-grid).
 */
export async function detectOdometerPhoto(imageBuffer: Buffer): Promise<OdometerDetectionResult> {
  const minRequired = Math.max(0.5, Math.min(0.65, parseFloat(process.env.ODOMETER_MIN_CONFIDENCE || '0.55') || 0.55));

  try {
    // 1. Grayscale analysis (with dimensions capped at 320px)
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

    const w = info.width;
    const h = info.height;
    let edgeCount = 0;
    let comparisons = 0;
    let highFreqAlternations = 0;

    for (let y = 0; y < h - 1; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < w - 1; x++) {
        const idx = rowOffset + x;
        const dx = Math.abs(pixels[idx] - pixels[idx + 1]);
        const dy = Math.abs(pixels[idx] - pixels[idx + w]);
        if (dx > 20 || dy > 20) edgeCount++;
        // Check 1px/2px sign-flip striping (common in screen moiré patterns)
        if (x > 0 && x < w - 2) {
          const d1 = pixels[idx] - pixels[idx - 1];
          const d2 = pixels[idx + 1] - pixels[idx];
          if (Math.abs(d1) > 18 && Math.abs(d2) > 18 && d1 * d2 < 0) {
            highFreqAlternations++;
          }
        }
        comparisons++;
      }
    }
    const edgeRatio = comparisons > 0 ? edgeCount / comparisons : 0;
    const moireScore = comparisons > 0 ? highFreqAlternations / comparisons : 0;

    // 2. RGB blue-channel glow check (detects bright backlit phone/laptop screen photos)
    let blueGlowRatio = 0;
    try {
      const rgb = await sharp(imageBuffer)
        .resize(160, 160, { fit: 'inside', withoutEnlargement: true })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const ch = rgb.info.channels;
      if (ch >= 3) {
        let blueDominant = 0;
        const pxCount = rgb.info.width * rgb.info.height;
        for (let i = 0; i < rgb.data.length; i += ch) {
          const r = rgb.data[i];
          const g = rgb.data[i + 1];
          const b = rgb.data[i + 2];
          if (b > 150 && b - r > 28 && b - g > 12) blueDominant++;
        }
        blueGlowRatio = pxCount > 0 ? blueDominant / pxCount : 0;
      }
    } catch (_) {}

    const baseDetails = {
      meanBrightness: +mean.toFixed(1),
      stdDev: +stdDev.toFixed(1),
      edgeRatio: +edgeRatio.toFixed(3),
      blueGlowRatio: +blueGlowRatio.toFixed(3),
      moireScore: +moireScore.toFixed(3),
      minRequired,
    };

    if (mean < 14) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0.1,
        message: '❌ Odometer Too Dark (10%): Camera appears covered or dark. Capture a clear lit odometer photo.',
        details: baseDetails,
      };
    }

    if (mean > 246 && stdDev < 12) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0.1,
        message: '❌ Odometer Overexposed / Blank (10%): Move out of direct glare and focus on the meter.',
        details: baseDetails,
      };
    }

    if (stdDev < 12 || edgeRatio < 0.012) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0.18,
        message: '❌ Odometer Not Detected (18%): Blank wall or flat surface detected. Capture your real bike/car odometer.',
        details: baseDetails,
      };
    }

    // Anti-malpractice: block strong screen moiré or dominant blue backlit screen photo
    if (moireScore > 0.24) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0.25,
        message: '❌ Malpractice Blocked (25%): Screen pixel pattern detected. Capture your real live odometer, not another device screen.',
        details: baseDetails,
      };
    }

    if (blueGlowRatio > 0.42) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence: 0.3,
        message: '❌ Malpractice Blocked (30%): Backlit phone/screen glare detected. Capture the real vehicle odometer live.',
        details: baseDetails,
      };
    }

    // 3. Optional Gemini Vision verification (real live odometer anti-malpractice + digit OCR)
    let detectedKm: number | null = null;
    let geminiVerified = false;
    let confidence = 0;
    let ocrMeta: { ocrTokens: number; ocrKeywords: string[]; ocrConfidence: number; ocrPass: string } | null = null;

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
                      text: 'Analyze this image strictly as a vehicle odometer check. Reply ONLY as compact JSON: {"isRealOdometer": true/false, "isScreenOrRecapture": true/false, "confidence": 0.0-1.0, "km": number or null}. Set isRealOdometer=false for ANY random object (earphones, hand, face, wall, desk, food, etc.). Set isScreenOrRecapture=true if it is a photo of another phone/laptop/monitor screen or printed paper.',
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
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed.isScreenOrRecapture === true) {
              return {
                isOdometer: false,
                detectedKm: null,
                confidence: 0.15,
                message: '❌ Malpractice Blocked: Photo of another device screen or printed image detected. Capture live odometer only.',
                details: baseDetails,
              };
            }
            if (parsed.isRealOdometer === false) {
              return {
                isOdometer: false,
                detectedKm: null,
                confidence: 0.15,
                message: '❌ Odometer Not Detected: This does not look like a real bike/car odometer meter. Capture your live odometer.',
                details: baseDetails,
              };
            }
            if (typeof parsed.km === 'number' && !isNaN(parsed.km) && parsed.km >= 0) {
              detectedKm = parsed.km;
            }
            confidence =
              typeof parsed.confidence === 'number' && parsed.confidence > 0 && parsed.confidence <= 1
                ? +parsed.confidence.toFixed(3)
                : 0.82;
            geminiVerified = true;
          }
        }
      } catch (_) {}
    }

    // 4. Self-hosted Real Odometer OCR Check (tesseract.js — rejects earphones, hands, desks, etc.)
    if (!geminiVerified) {
      const worker = await getOcrWorker();

      // Pass A: Normal enhanced grayscale (best for light LCD / analog dials)
      const normalPng = await sharp(imageBuffer)
        .resize(720, 720, { fit: 'inside', withoutEnlargement: true })
        .grayscale()
        .normalise()
        .sharpen()
        .png()
        .toBuffer();

      const resA: any = await worker.recognize(normalPng);
      const wordsA = extractWordsFromTesseract(resA);
      let bestSig = analyzeOcrResult(resA?.data?.text || '', wordsA);
      let bestScore = scoreOcrSignal(bestSig, stdDev, edgeRatio);
      let bestPass = 'normal';

      // Pass B: Inverted grayscale (best for bright white/amber glowing digits on dark bike LCD)
      if (bestScore < minRequired || (!bestSig.hasLongKmNumber && bestSig.keywords.length === 0)) {
        const invPng = await sharp(imageBuffer)
          .resize(720, 720, { fit: 'inside', withoutEnlargement: true })
          .grayscale()
          .negate()
          .normalise()
          .sharpen()
          .png()
          .toBuffer();

        const resB: any = await worker.recognize(invPng);
        const wordsB = extractWordsFromTesseract(resB);
        const sigB = analyzeOcrResult(resB?.data?.text || '', wordsB);
        const scoreB = scoreOcrSignal(sigB, stdDev, edgeRatio);
        if (scoreB > bestScore) {
          bestSig = sigB;
          bestScore = scoreB;
          bestPass = 'inverted';
        }
      }

      ocrMeta = {
        ocrTokens: bestSig.numericTokens.length,
        ocrKeywords: bestSig.keywords,
        ocrConfidence: +bestSig.bestNumericConf.toFixed(1),
        ocrPass: bestPass,
      };

      const detailsWithOcr = { ...baseDetails, ...ocrMeta };

      // Strictly block non-meter objects (no real KM digits, no dial numbers, no meter keywords)
      const hasRealMeterSignal =
        (bestSig.hasLongKmNumber && bestSig.bestNumericConf >= 38) ||
        (bestSig.numericTokens.length >= 2 && bestSig.bestNumericConf >= 40) ||
        (bestSig.keywords.length >= 1 && bestSig.numericTokens.length >= 1);

      if (!hasRealMeterSignal) {
        const rejectPct = Math.min(35, Math.max(12, Math.round(bestScore * 100)));
        return {
          isOdometer: false,
          detectedKm: null,
          confidence: +(rejectPct / 100).toFixed(2),
          message: `❌ Odometer Not Detected (${rejectPct}%): No live meter digits or KM reading found. Random objects (earphones, hand, desk, etc.) are not accepted — focus clearly on your bike/car odometer.`,
          details: detailsWithOcr,
        };
      }

      confidence = bestScore;
      detectedKm = bestSig.detectedKm;

      // Mild penalty if borderline blue glow or moiré is present
      if (blueGlowRatio > 0.2) confidence = +(confidence - 0.12).toFixed(3);
      if (moireScore > 0.14) confidence = +(confidence - 0.12).toFixed(3);
      confidence = Math.max(0.05, Math.min(0.99, confidence));

      const pct = Math.round(confidence * 100);
      if (confidence < minRequired) {
        return {
          isOdometer: false,
          detectedKm: null,
          confidence,
          message: `❌ Odometer Confidence Low (${pct}% — need at least ${Math.round(minRequired * 100)}%): Move closer, avoid glare, and clearly capture the bike/car meter digits.`,
          details: detailsWithOcr,
        };
      }

      return {
        isOdometer: true,
        detectedKm,
        confidence,
        message:
          detectedKm !== null
            ? `✅ Real Odometer Verified (${pct}% match) • Detected: ${detectedKm} KM`
            : `✅ Real Odometer Verified (${pct}% confidence).`,
        details: detailsWithOcr,
      };
    }

    // Mild penalty if borderline blue glow or moiré is present (Gemini path)
    if (blueGlowRatio > 0.2) confidence = +(confidence - 0.12).toFixed(3);
    if (moireScore > 0.14) confidence = +(confidence - 0.12).toFixed(3);
    confidence = Math.max(0.05, Math.min(0.99, confidence));

    const pct = Math.round(confidence * 100);
    if (confidence < minRequired) {
      return {
        isOdometer: false,
        detectedKm: null,
        confidence,
        message: `❌ Odometer Confidence Low (${pct}% — need at least ${Math.round(minRequired * 100)}%): Move out of glare or wipe lens and retake your real odometer photo.`,
        details: baseDetails,
      };
    }

    return {
      isOdometer: true,
      detectedKm,
      confidence,
      message:
        detectedKm !== null
          ? `✅ Real Odometer Verified (${pct}% match) • Detected: ${detectedKm} KM`
          : `✅ Real Odometer Verified (${pct}% confidence).`,
      details: baseDetails,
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
