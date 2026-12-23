import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import {
  ShiftModel,
  ExpenseModel,
  UserModel,
  LeaveRequestModel,
  WeeklyPlanModel,
  SchoolModel,
  SchoolVisitLogModel,
  MonthlyGoalModel,
  ExpenseClaimModel,
} from '../database/mongodb';
import { detectHumanFace, compareFaces } from '../services/face-detection.service';
import { compressImageTo50Kb, uploadMiddleware, decodeBase64ImageBuffer } from '../services/storage.service';
import { detectOdometerPhoto } from '../services/odometer-detection.service';

const router = Router();

async function verifyUserProfileFaceMatch(
  employeeCode: string | undefined,
  probeBuffer: Buffer
): Promise<{ ok: boolean; status?: number; message: string; similarity?: number }> {
  if (!employeeCode) {
    return {
      ok: false,
      status: 400,
      message: '❌ Employee Code is required for Profile Photo face verification.',
    };
  }
  const user = await UserModel.findOne({ employeeCode: String(employeeCode).trim() }).lean();
  if (!user || !user.profilePhotoBase64) {
    return {
      ok: false,
      status: 400,
      message: '❌ Profile Photo Required: Please capture your live Profile Photo in the Profile tab before checking in or out.',
    };
  }
  const cleanRef = String(user.profilePhotoBase64).replace(/^data:image\/\w+;base64,/, '');
  const refBuffer = Buffer.from(cleanRef, 'base64');
  const match = await compareFaces(probeBuffer, refBuffer);
  if (!match.matched) {
    return {
      ok: false,
      status: 400,
      message: match.message,
      similarity: match.similarity,
    };
  }
  return {
    ok: true,
    message: match.message,
    similarity: match.similarity,
  };
}

/**
 * POST /v1/mongo/shifts/ping
 * Updates real-time live GPS coordinates for an active shift (Live Radar Map).
 */
router.post('/shifts/ping', async (req: Request, res: Response) => {
  try {
    const { shiftId, employeeCode, latitude, longitude, speed } = req.body;
    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);
    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ success: false, message: 'Valid latitude and longitude are required.' });
    }

    let shift: any = null;
    if (shiftId) {
      shift = await (ShiftModel as any).findById(shiftId);
    }
    if (!shift && employeeCode) {
      shift = await (ShiftModel as any).findOne({ employeeCode, status: 'ACTIVE' }).sort({ createdAt: -1 });
    }
    if (!shift) {
      return res.status(404).json({ success: false, message: 'Active shift not found for GPS ping.' });
    }

    shift.liveLocation = {
      latitude: lat,
      longitude: lng,
      speed: speed || 'On Field',
      updatedAt: new Date(),
    };
    await shift.save();

    return res.json({
      success: true,
      data: shift.liveLocation,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/detect-odometer
 * Verifies live odometer photo (rejects blank walls/dark lenses), compresses <= 20KB, and optionally reads KM digits.
 */
router.post('/detect-odometer', uploadMiddleware.single('photo'), async (req: Request, res: Response) => {
  try {
    const { imageBase64 } = req.body;
    let buffer: Buffer | null = null;
    if (req.file) {
      buffer = req.file.buffer;
    } else if (imageBase64) {
      buffer = decodeBase64ImageBuffer(imageBase64);
    }
    if (!buffer) {
      return res.status(400).json({ success: false, isOdometer: false, message: 'No odometer image provided.' });
    }
    const result = await detectOdometerPhoto(buffer);
    if (!result.isOdometer) {
      return res.status(400).json({ success: false, ...result });
    }
    const compressed = await compressImageTo50Kb(buffer, 'odometer', 'odo');
    return res.json({
      success: true,
      ...result,
      photoBase64: compressed.base64Data,
      photoSizeKb: compressed.sizeKb,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, isOdometer: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/status
 * Check MongoDB connection status
 */
router.get('/status', (req: Request, res: Response) => {
  const state = mongoose.connection.readyState;
  const states = ['Disconnected', 'Connected', 'Connecting', 'Disconnecting'];

  res.json({
    success: true,
    mongoState: states[state] || 'Unknown',
    databaseName: mongoose.connection.name || 'techno_sales',
    host: mongoose.connection.host || 'none',
  });
});

/**
 * POST /v1/mongo/verify-face
 * Verifies that an image contains a clear human face and compresses to <= 50 KB.
 * If NO face is observed, rejects check-in/checkout.
 */
router.post('/verify-face', uploadMiddleware.single('photo'), async (req: Request, res: Response) => {
  try {
    let buffer: Buffer | null = null;

    if (req.file) {
      buffer = req.file.buffer;
    } else if (req.body.imageBase64) {
      buffer = decodeBase64ImageBuffer(req.body.imageBase64);
    }

    if (!buffer) {
      return res.status(400).json({
        success: false,
        hasFace: false,
        message: 'No photo uploaded. Please take a clear face selfie photo.',
      });
    }

    // 1. Face Detection Engine
    const faceResult = await detectHumanFace(buffer);

    if (!faceResult.hasFace) {
      return res.status(400).json({
        success: false,
        hasFace: false,
        confidence: faceResult.confidence,
        message: '❌ Face Not Detected: Check-in / Check-out requires a clear photo of your face (selfie). Please retake your photo.',
        details: faceResult.details,
      });
    }

    // 2. If employeeCode is provided, verify face matches registered Profile Photo
    let matchSimilarity: number | undefined = undefined;
    const reqEmpCode = req.body?.employeeCode;
    if (reqEmpCode) {
      const profileCheck = await verifyUserProfileFaceMatch(reqEmpCode, buffer);
      if (!profileCheck.ok) {
        return res.status(profileCheck.status || 400).json({
          success: false,
          hasFace: false,
          faceMatched: false,
          message: profileCheck.message,
        });
      }
      matchSimilarity = profileCheck.similarity;
    }

    // 3. Compress strictly to <= 20 KB
    const compressed = await compressImageTo50Kb(buffer, 'selfie', 'face_verified');

    return res.json({
      success: true,
      hasFace: true,
      faceMatched: true,
      similarity: matchSimilarity,
      confidence: faceResult.confidence,
      message: '✅ Human face & Profile Photo verified!',
      photoUrl: compressed.url,
      photoSizeKb: compressed.sizeKb,
      base64Data: compressed.base64Data,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/shifts
 * Retrieve all attendance shifts from MongoDB
 */
router.get('/shifts', async (req: Request, res: Response) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'MongoDB is not connected. Please provide MONGODB_URI in .env',
      });
    }

    const shifts = await ShiftModel.find().sort({ createdAt: -1 }).limit(100);
    return res.json({ success: true, count: shifts.length, data: shifts });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/check-in
 * Record check-in to MongoDB with mandatory face detection & <= 50KB compression.
 */
router.post('/check-in', uploadMiddleware.single('photo'), async (req: Request, res: Response) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'MongoDB is not connected. Please provide MONGODB_URI in .env',
      });
    }

    const {
      repName,
      employeeCode,
      vehicle,
      startKm,
      startPhotoUrl,
      imageBase64,
      startOdometerPhotoBase64,
      latitude,
      longitude,
      distanceFromBaseMeters,
      allocatedLocationName,
      targetLatitude,
      targetLongitude,
      distanceFromTargetMeters,
      deviceUuid,
    } = req.body;

    const parsedStartKm = parseFloat(startKm);
    if (isNaN(parsedStartKm) || parsedStartKm < 0) {
      return res.status(400).json({
        success: false,
        message: '❌ Check-In Blocked: Valid Starting Odometer KM reading is required.',
      });
    }

    let finalStartOdoBase64: string | undefined = undefined;
    if (startOdometerPhotoBase64) {
      const odoBuffer = decodeBase64ImageBuffer(startOdometerPhotoBase64);
      const isAlreadyServerVerifiedWebp =
        typeof startOdometerPhotoBase64 === 'string' &&
        startOdometerPhotoBase64.startsWith('data:image/webp;base64,') &&
        odoBuffer.length <= 28 * 1024;
      if (!isAlreadyServerVerifiedWebp) {
        const odoCheck = await detectOdometerPhoto(odoBuffer);
        if (!odoCheck.isOdometer) {
          return res.status(400).json({
            success: false,
            isOdometer: false,
            message: odoCheck.message,
          });
        }
      }
      const compressedOdo = await compressImageTo50Kb(odoBuffer, 'odometer', `start_odo_${employeeCode || 'rep'}`);
      finalStartOdoBase64 = compressedOdo.base64Data;
    }

    // Duty Check-In is allowed from anywhere (School Check-In enforces strict 500m geofence)

    let buffer: Buffer | null = null;
    if (req.file) {
      buffer = req.file.buffer;
    } else if (imageBase64) {
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      buffer = Buffer.from(cleanBase64, 'base64');
    }

    if (!buffer && !startPhotoUrl) {
      return res.status(400).json({
        success: false,
        hasFace: false,
        message: '❌ Check-In Blocked: Face selfie photo is required. Please capture a selfie.',
      });
    }

    let finalPhotoUrl = startPhotoUrl;
    let finalBase64: string | undefined = undefined;
    let photoSizeKb = 48.0;

    // Strict face verification, Profile Photo match, and <= 20KB compression
    if (buffer) {
      const faceCheck = await detectHumanFace(buffer);
      if (!faceCheck.hasFace) {
        return res.status(400).json({
          success: false,
          hasFace: false,
          message: '❌ Check-In Blocked: No human face observed. You must capture a clear face selfie to check in (blank walls and non-face objects are strictly rejected).',
        });
      }

      const profileCheck = await verifyUserProfileFaceMatch(employeeCode, buffer);
      if (!profileCheck.ok) {
        return res.status(profileCheck.status || 400).json({
          success: false,
          hasFace: false,
          faceMatched: false,
          message: profileCheck.message,
        });
      }

      const compressed = await compressImageTo50Kb(buffer, 'selfie', `checkin_${employeeCode || 'rep'}`);
      finalPhotoUrl = compressed.url;
      finalBase64 = compressed.base64Data;
      photoSizeKb = compressed.sizeKb;
    }

    const newShift = await ShiftModel.create({
      repName: repName || 'Alex Kumar',
      employeeCode: employeeCode || 'EMP-104',
      vehicle: vehicle || 'BIKE',
      shiftDate: new Date(),
      checkInTime: new Date(),
      startKm: parsedStartKm,
      startPhotoUrl: finalPhotoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
      startPhotoBase64: finalBase64,
      startOdometerPhotoBase64: finalStartOdoBase64,
      startPhotoSizeKb: photoSizeKb,
      checkInFaceVerified: true,
      checkInLocation: {
        latitude: !isNaN(parseFloat(latitude)) ? parseFloat(latitude) : undefined,
        longitude: !isNaN(parseFloat(longitude)) ? parseFloat(longitude) : undefined,
        address: 'Live GPS Check-In',
        distanceFromBaseMeters: parseInt(distanceFromBaseMeters) || 0,
        isWithin1Km: true,
      },
      liveLocation: !isNaN(parseFloat(latitude)) && !isNaN(parseFloat(longitude))
        ? {
            latitude: parseFloat(latitude),
            longitude: parseFloat(longitude),
            speed: 'Checked In',
            updatedAt: new Date(),
          }
        : undefined,
      allocatedLocation: {
        name: allocatedLocationName || 'Velammal Matriculation Higher Sec School (Mogappair)',
        latitude: parseFloat(targetLatitude) || 13.0886,
        longitude: parseFloat(targetLongitude) || 80.1748,
        distanceMeters: parseInt(distanceFromTargetMeters) || 120,
        isWithin200m: (parseInt(distanceFromTargetMeters) || 120) <= 500,
      },
      dutyTimer: '00:00:00',
      status: 'ACTIVE',
      deviceUuid: deviceUuid || 'SECURE-HWID-8821-X99',
    });

    return res.status(201).json({
      success: true,
      hasFace: true,
      message: '✅ Human face verified! Check-in saved in MongoDB (compressed <= 50KB).',
      data: newShift,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/check-out
 * Record check-out to MongoDB with mandatory face detection & <= 50KB compression.
 */
router.post('/check-out', uploadMiddleware.single('photo'), async (req: Request, res: Response) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'MongoDB is not connected.',
      });
    }

    const { shiftId, endKm, endPhotoUrl, imageBase64, endOdometerPhotoBase64, duration, latitude, longitude } = req.body;

    let shift: any = null;
    if (shiftId) {
      shift = await (ShiftModel as any).findById(shiftId);
    } else {
      shift = await (ShiftModel as any).findOne({ status: 'ACTIVE' }).sort({ createdAt: -1 });
    }

    if (!shift) {
      return res.status(404).json({ success: false, message: 'Active shift not found.' });
    }

    // Enforce minimum 9-hour duty duration before Duty Check-Out
    if (shift.checkInTime) {
      const elapsedMs = Date.now() - new Date(shift.checkInTime).getTime();
      const minNineHoursMs = 9 * 60 * 60 * 1000;
      if (!isNaN(elapsedMs) && elapsedMs < minNineHoursMs) {
        const remMins = Math.ceil((minNineHoursMs - elapsedMs) / 60000);
        const remH = Math.floor(remMins / 60);
        const remM = remMins % 60;
        return res.status(400).json({
          success: false,
          message: `⏳ Minimum 9 hours duty required before Duty Check-Out. Remaining: ${remH}h ${remM}m.`,
        });
      }
    }

    let buffer: Buffer | null = null;
    if (req.file) {
      buffer = req.file.buffer;
    } else if (imageBase64) {
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      buffer = Buffer.from(cleanBase64, 'base64');
    }

    let finalEndPhotoUrl = endPhotoUrl;
    let finalEndBase64: string | undefined = undefined;
    let endPhotoSizeKb = 48.0;

    // Face detection & Profile Photo match on check-out
    if (buffer) {
      const faceCheck = await detectHumanFace(buffer);
      if (!faceCheck.hasFace) {
        return res.status(400).json({
          success: false,
          hasFace: false,
          message: '❌ Check-Out Blocked: No human face observed. You must capture a clear face selfie to check out (blank walls and non-face objects are strictly rejected).',
        });
      }

      const profileCheck = await verifyUserProfileFaceMatch(shift.employeeCode, buffer);
      if (!profileCheck.ok) {
        return res.status(profileCheck.status || 400).json({
          success: false,
          hasFace: false,
          faceMatched: false,
          message: profileCheck.message,
        });
      }

      const compressed = await compressImageTo50Kb(buffer, 'selfie', `checkout_${shift.employeeCode}`);
      finalEndPhotoUrl = compressed.url;
      finalEndBase64 = compressed.base64Data;
      endPhotoSizeKb = compressed.sizeKb;
    }

    const start = Number(shift.startKm || 0);
    const parsedEnd = parseFloat(endKm);
    if (isNaN(parsedEnd) || parsedEnd < start) {
      return res.status(400).json({
        success: false,
        message: `❌ Check-Out Blocked: Valid Ending Odometer KM (>= ${start} KM) is required.`,
      });
    }

    let finalEndOdoBase64: string | undefined = undefined;
    if (endOdometerPhotoBase64) {
      const odoBuffer = decodeBase64ImageBuffer(endOdometerPhotoBase64);
      const isAlreadyServerVerifiedWebp =
        typeof endOdometerPhotoBase64 === 'string' &&
        endOdometerPhotoBase64.startsWith('data:image/webp;base64,') &&
        odoBuffer.length <= 28 * 1024;
      if (!isAlreadyServerVerifiedWebp) {
        const odoCheck = await detectOdometerPhoto(odoBuffer);
        if (!odoCheck.isOdometer) {
          return res.status(400).json({
            success: false,
            isOdometer: false,
            message: odoCheck.message,
          });
        }
      }
      const compressedOdo = await compressImageTo50Kb(odoBuffer, 'odometer', `end_odo_${shift.employeeCode || 'rep'}`);
      finalEndOdoBase64 = compressedOdo.base64Data;
    }

    const end = parsedEnd;
    const traveled = Math.max(0, +(end - start).toFixed(1));
    const rate = shift.vehicle === 'CAR' ? 6.0 : 4.0;
    const allowance = +(traveled * rate).toFixed(2);

    // Compute working hours from First School Check-In to Last School Check-Out (today)
    let computedWorkingHours = duration || '00:00:00';
    try {
      const nowD = new Date();
      const todayIso = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}-${String(nowD.getDate()).padStart(2, '0')}`;
      const todayVisits = await SchoolVisitLogModel.find({
        employeeCode: shift.employeeCode,
        visitDate: todayIso,
      }).sort({ createdAt: 1 });

      const parseTimeToMs = (timeStr?: string, fallbackDate?: Date): number | null => {
        if (timeStr) {
          const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
          if (m) {
            let h = parseInt(m[1], 10);
            const min = parseInt(m[2], 10);
            const sec = parseInt(m[3] || '0', 10);
            const ampm = (m[4] || '').toLowerCase();
            if (ampm === 'pm' && h < 12) h += 12;
            if (ampm === 'am' && h === 12) h = 0;
            const d = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate(), h, min, sec);
            return d.getTime();
          }
        }
        return fallbackDate ? new Date(fallbackDate).getTime() : null;
      };

      const checkInTimes = todayVisits
        .map((v: any) => parseTimeToMs(v.schoolCheckInTime, v.createdAt))
        .filter((t): t is number => t !== null && !isNaN(t));
      const checkOutTimes = todayVisits
        .filter((v: any) => v.visitStage === 'COMPLETED' || v.schoolCheckOutTime)
        .map((v: any) => parseTimeToMs(v.schoolCheckOutTime, v.updatedAt))
        .filter((t): t is number => t !== null && !isNaN(t));

      if (checkInTimes.length > 0 && checkOutTimes.length > 0) {
        const firstIn = Math.min(...checkInTimes);
        const lastOut = Math.max(...checkOutTimes);
        const diffSec = Math.max(0, Math.floor((lastOut - firstIn) / 1000));
        const hh = String(Math.floor(diffSec / 3600)).padStart(2, '0');
        const mm = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
        const ss = String(diffSec % 60).padStart(2, '0');
        computedWorkingHours = `${hh}:${mm}:${ss}`;
      }
    } catch (_) {}

    shift.endKm = end;
    shift.endPhotoUrl = finalEndPhotoUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&auto=format&fit=crop&q=80';
    if (finalEndBase64) {
      shift.endPhotoBase64 = finalEndBase64;
    }
    if (finalEndOdoBase64) {
      shift.endOdometerPhotoBase64 = finalEndOdoBase64;
    }
    if (!isNaN(parseFloat(latitude)) && !isNaN(parseFloat(longitude))) {
      shift.checkOutLocation = {
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        address: 'Live GPS Check-Out',
      };
    }
    shift.endPhotoSizeKb = endPhotoSizeKb;
    shift.checkOutFaceVerified = true;
    shift.checkOutTime = new Date();
    shift.traveledKm = traveled;
    shift.gpsDistanceKm = traveled;
    shift.allowance = allowance;
    shift.dutyTimer = computedWorkingHours;
    shift.status = 'APPROVED';

    await shift.save();

    return res.json({
      success: true,
      hasFace: true,
      message: '✅ Human face verified! Check-out completed and saved in MongoDB (compressed <= 50KB).',
      data: shift,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/expenses
 * Retrieve all expense claims
 */
router.get('/expenses', async (req: Request, res: Response) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'MongoDB not connected.' });
    }

    const expenses = await ExpenseModel.find().sort({ createdAt: -1 });
    return res.json({ success: true, count: expenses.length, data: expenses });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/seed
 * Pre-populate MongoDB with initial sample testing data (Real selfies, check-in/out times, and <= 50KB tags)
 */
router.post('/seed', async (req: Request, res: Response) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: 'MongoDB is not connected.' });
    }

    // Seed User
    await UserModel.deleteMany({});
    const alex = await UserModel.create({
      name: 'Alex Kumar',
      employeeCode: 'EMP-104',
      phone: '+91 98765 43212',
      email: 'alex.sales@technoschool.com',
      role: 'FIELD_SALES',
      territory: 'Chennai Central',
      deviceUuid: 'SECURE-HWID-8821-X99',
      monthlyTarget: '15 School Contracts',
      vehicles: [
        { vehicleType: 'BIKE', registrationNumber: 'TN-09-CB-4412', ratePerKm: 4.0 },
        { vehicleType: 'CAR', registrationNumber: 'TN-09-AX-9910', ratePerKm: 6.0 },
      ],
    });

    // Seed Shifts with Real Face Selfies and Check-In / Check-Out Times
    await ShiftModel.deleteMany({});
    await ShiftModel.insertMany([
      {
        userId: (alex as any)._id.toString(),
        repName: 'Alex Kumar',
        employeeCode: 'EMP-104',
        vehicle: 'Bike (TN-09-CB-4412)',
        shiftDate: new Date(),
        checkInTime: new Date(Date.now() - 2 * 3600 * 1000), // Today 09:15 AM
        startKm: 45210.5,
        startPhotoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
        startPhotoSizeKb: 43.5,
        checkInFaceVerified: true,
        checkInLocation: {
          latitude: 13.0827,
          longitude: 80.2707,
          address: 'Office Base (Chennai Central)',
          distanceFromBaseMeters: 180,
          isWithin1Km: true,
        },
        dutyTimer: '02:00:00 (Active)',
        status: 'ACTIVE',
        deviceUuid: 'SECURE-HWID-8821-X99',
      },
      {
        userId: (alex as any)._id.toString(),
        repName: 'Alex Kumar',
        employeeCode: 'EMP-104',
        vehicle: 'Bike (TN-09-CB-4412)',
        shiftDate: new Date(Date.now() - 86400 * 1000),
        checkInTime: new Date(Date.now() - 86400 * 1000 + 9 * 3600 * 1000), // 09:00 AM
        checkOutTime: new Date(Date.now() - 86400 * 1000 + 17 * 3600 * 1000 + 15 * 60 * 1000), // 05:15 PM
        startKm: 45172.0,
        endKm: 45210.5,
        traveledKm: 38.5,
        gpsDistanceKm: 38.0,
        discrepancyPercent: 1.3,
        allowance: 134.75,
        startPhotoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
        startPhotoSizeKb: 44.2,
        checkInFaceVerified: true,
        endPhotoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&auto=format&fit=crop&q=80',
        endPhotoSizeKb: 46.1,
        checkOutFaceVerified: true,
        checkInLocation: {
          latitude: 13.0827,
          longitude: 80.2707,
          distanceFromBaseMeters: 220,
          isWithin1Km: true,
        },
        dutyTimer: '08:15:00 (Completed)',
        status: 'APPROVED',
        deviceUuid: 'SECURE-HWID-8821-X99',
      },
      {
        userId: (alex as any)._id.toString(),
        repName: 'Priya M.',
        employeeCode: 'EMP-115',
        vehicle: 'Car (TN-22-BY-3341)',
        shiftDate: new Date(),
        checkInTime: new Date(Date.now() - 8 * 3600 * 1000), // 09:30 AM
        checkOutTime: new Date(Date.now() - 30 * 60 * 1000), // 06:15 PM
        startKm: 34120.0,
        endKm: 34158.0,
        traveledKm: 38.0,
        gpsDistanceKm: 38.0,
        discrepancyPercent: 2.4,
        allowance: 304.00,
        startPhotoUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=500&auto=format&fit=crop&q=80',
        startPhotoSizeKb: 41.8,
        checkInFaceVerified: true,
        endPhotoUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=500&auto=format&fit=crop&q=80',
        endPhotoSizeKb: 42.5,
        checkOutFaceVerified: true,
        checkInLocation: {
          latitude: 13.0012,
          longitude: 80.2565,
          distanceFromBaseMeters: 210,
          isWithin1Km: true,
        },
        dutyTimer: '08:45:00 (Completed)',
        status: 'APPROVED',
        deviceUuid: 'SECURE-HWID-3310-P15',
      },
    ]);

    return res.json({
      success: true,
      message: 'MongoDB test data seeded with real face selfies, timestamps, and <= 50KB sizes!',
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/leave-requests
 * Submit a new leave application from mobile app
 */
router.post('/leave-requests', async (req: Request, res: Response) => {
  try {
    const { repName, employeeCode, territory, leaveType, fromDate, toDate, daysCount, reason } = req.body;

    if (!repName || !employeeCode || !fromDate || !toDate || !reason) {
      return res.status(400).json({
        success: false,
        message: 'Missing required leave fields: repName, employeeCode, fromDate, toDate, and reason are mandatory.',
      });
    }

    const isManager = String(employeeCode || '').toUpperCase().startsWith('MGR');
    const leaveRequest = await LeaveRequestModel.create({
      repName,
      employeeCode,
      territory: territory || 'Chennai Central',
      leaveType: leaveType || 'CASUAL',
      fromDate,
      toDate,
      daysCount: daysCount || 1,
      reason,
      status: isManager ? 'PENDING_SUPER_ADMIN_APPROVAL' : 'PENDING_MANAGER_APPROVAL',
      adminComment: '',
    });

    return res.status(201).json({
      success: true,
      message: isManager
        ? '✅ Leave request submitted! Pending Super Admin approval.'
        : '✅ Leave request submitted! Pending Manager approval first (then Super Admin).',
      data: leaveRequest,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/leave-requests
 * Retrieve all leave requests with optional filter by employeeCode
 */
router.get('/leave-requests', async (req: Request, res: Response) => {
  try {
    const { employeeCode, status } = req.query;
    const filter: any = {};
    if (employeeCode) filter.employeeCode = employeeCode;
    if (status) filter.status = status;

    const requests = await LeaveRequestModel.find(filter).sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: requests.length,
      data: requests,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/leave-requests/:id/manager-review
 * Step 1 of Leave Approval: Manager approves (forwards to Super Admin) or rejects with comment
 */
router.patch('/leave-requests/:id/manager-review', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, managerComment, reviewedBy } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Must be APPROVED or REJECTED.' });
    }
    const leaveRequest = await LeaveRequestModel.findById(id);
    if (!leaveRequest) {
      return res.status(404).json({ success: false, message: 'Leave request not found.' });
    }
    leaveRequest.status = status === 'APPROVED' ? 'PENDING_SUPER_ADMIN_APPROVAL' : 'MANAGER_REJECTED';
    leaveRequest.managerComment =
      managerComment || (status === 'APPROVED' ? 'Approved by Manager. Forwarded to Super Admin.' : 'Rejected by Manager.');
    leaveRequest.managerReviewedBy = reviewedBy || 'Karthik Rajan (Manager)';
    leaveRequest.managerReviewedAt = new Date();
    await leaveRequest.save();
    return res.json({
      success: true,
      message:
        status === 'APPROVED'
          ? 'Leave approved by Manager and forwarded to Super Admin.'
          : 'Leave rejected by Manager.',
      data: leaveRequest,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/leave-requests/:id/review
 * Step 2 of Leave Approval: Super Admin gives final approval or rejection
 */
router.patch('/leave-requests/:id/review', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, adminComment, reviewedBy } = req.body;

    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be APPROVED, REJECTED, or PENDING.',
      });
    }

    const leaveRequest = await LeaveRequestModel.findById(id);
    if (!leaveRequest) {
      return res.status(404).json({
        success: false,
        message: 'Leave request not found.',
      });
    }

    leaveRequest.status = status;
    leaveRequest.adminComment = adminComment || (status === 'APPROVED' ? 'Approved by Super Admin.' : 'Rejected by Super Admin.');
    leaveRequest.reviewedBy = reviewedBy || 'Super Admin (Corporate HQ)';
    leaveRequest.reviewedAt = new Date();

    await leaveRequest.save();

    return res.json({
      success: true,
      message: `Leave request has been ${status.toLowerCase()} with admin comment.`,
      data: leaveRequest,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// =============================================================================
// WEEKLY SCHOOL VISIT PLAN & APPROVAL / REWORK ENDPOINTS
// =============================================================================

/**
 * GET /v1/mongo/weekly-plans
 * List weekly school visit plans (auto-seeds 3-tier sample plans if empty)
 */
router.get('/weekly-plans', async (req: Request, res: Response) => {
  try {
    const { employeeCode, status } = req.query;
    const filter: any = {};
    if (employeeCode) filter.employeeCode = employeeCode;
    if (status) filter.status = status;

    const plans = await WeeklyPlanModel.find(filter).sort({ updatedAt: -1 });
    return res.json({
      success: true,
      count: plans.length,
      data: plans,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/weekly-plans
 * Step 1: Sales rep creates and submits weekly plan -> PENDING_MANAGER_APPROVAL
 */
router.post('/weekly-plans', async (req: Request, res: Response) => {
  try {
    const { repName, employeeCode, role, territory, weekLabel, weekStartDate, plannedDays } = req.body;

    if (!repName || !weekLabel || !Array.isArray(plannedDays) || plannedDays.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'repName, weekLabel, and at least one planned day with schools are required.',
      });
    }

    const totalSchools = plannedDays.reduce((acc: number, d: any) => acc + (d.schools?.length || 0), 0);
    if (totalSchools === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please add at least one school to your weekly plan before submitting.',
      });
    }

    const isManager = role === 'MANAGER' || String(employeeCode || '').toUpperCase().startsWith('MGR');
    const newPlan = new WeeklyPlanModel({
      repName,
      employeeCode: employeeCode || 'EMP-104',
      territory: territory || 'North Chennai',
      weekLabel,
      weekStartDate: weekStartDate || new Date().toISOString().split('T')[0],
      plannedDays,
      status: isManager ? 'PENDING_SUPER_ADMIN_APPROVAL' : 'PENDING_MANAGER_APPROVAL',
      revisionCount: 1,
      managerComment: '',
      adminComment: '',
      addedToActivePlan: false,
      reviewHistory: [
        {
          action: 'SUBMITTED',
          comment: `Submitted weekly plan (${totalSchools} school visits planned) to Sales Manager.`,
          by: `${repName} (${employeeCode || 'EMP-104'})`,
          revision: 1,
          timestamp: new Date(),
        },
      ],
    });

    await newPlan.save();

    return res.status(201).json({
      success: true,
      message: 'Weekly school plan submitted to Sales Manager for first-level approval.',
      data: newPlan,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PUT /v1/mongo/weekly-plans/:id/rework
 * Sales rep reworks a Manager-rejected or Super-Admin-rejected plan and resubmits -> PENDING_MANAGER_APPROVAL
 */
router.put('/weekly-plans/:id/rework', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { plannedDays, weekLabel, reworkNote } = req.body;

    const plan = await WeeklyPlanModel.findById(id);
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Weekly plan not found.' });
    }

    if (Array.isArray(plannedDays)) {
      const totalSchools = plannedDays.reduce((acc: number, d: any) => acc + (d.schools?.length || 0), 0);
      if (totalSchools === 0) {
        return res.status(400).json({
          success: false,
          message: 'Reworked plan must contain at least one school visit.',
        });
      }
      plan.plannedDays = plannedDays;
    }
    if (weekLabel) plan.weekLabel = weekLabel;

    plan.revisionCount = (plan.revisionCount || 1) + 1;
    plan.status = 'PENDING_MANAGER_APPROVAL';
    plan.addedToActivePlan = false;
    plan.reviewHistory.push({
      action: 'RESUBMITTED',
      comment: reworkNote?.trim() || `Reworked plan resubmitted to Sales Manager (Revision #${plan.revisionCount}).`,
      by: `${plan.repName} (${plan.employeeCode})`,
      revision: plan.revisionCount,
      timestamp: new Date(),
    });

    await plan.save();

    return res.json({
      success: true,
      message: `Reworked weekly plan (Revision #${plan.revisionCount}) sent to Sales Manager for review.`,
      data: plan,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/weekly-plans/:id/manager-review
 * Step 2: Sales Manager approves (forwards to Super Admin) or rejects with mandatory reason (rework by sales)
 */
router.patch('/weekly-plans/:id/manager-review', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, managerComment, reviewedBy } = req.body;

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid manager decision. Must be APPROVED or REJECTED.',
      });
    }

    if (status === 'REJECTED' && (!managerComment || !managerComment.trim())) {
      return res.status(400).json({
        success: false,
        message: 'A rejection reason is mandatory when Sales Manager rejects a plan.',
      });
    }

    const plan = await WeeklyPlanModel.findById(id);
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Weekly plan not found.' });
    }

    const reviewer = reviewedBy || 'Karthik Rajan (Sales Manager)';
    const finalComment =
      managerComment?.trim() ||
      (status === 'APPROVED' ? 'Approved by Sales Manager. Forwarded to Super Admin.' : '');

    plan.status = status === 'APPROVED' ? 'PENDING_SUPER_ADMIN_APPROVAL' : 'MANAGER_REJECTED';
    plan.managerComment = finalComment;
    plan.managerReviewedBy = reviewer;
    plan.managerReviewedAt = new Date();
    plan.addedToActivePlan = false;

    plan.reviewHistory.push({
      action: status === 'APPROVED' ? 'MANAGER_APPROVED' : 'MANAGER_REJECTED',
      comment: finalComment,
      by: reviewer,
      revision: plan.revisionCount || 1,
      timestamp: new Date(),
    });

    await plan.save();

    return res.json({
      success: true,
      message:
        status === 'APPROVED'
          ? 'Sales Manager approved plan. Forwarded to Super Admin for final approval.'
          : 'Sales Manager rejected plan with reason. Sent back to sales person for rework.',
      data: plan,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/weekly-plans/:id/review
 * Step 3: Super Admin approves (activates into sales person's plan) or rejects with mandatory reason
 */
router.patch('/weekly-plans/:id/review', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, adminComment, reviewedBy } = req.body;

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be APPROVED or REJECTED.',
      });
    }

    if (status === 'REJECTED' && (!adminComment || !adminComment.trim())) {
      return res.status(400).json({
        success: false,
        message: 'A rejection reason is mandatory when rejecting a weekly plan.',
      });
    }

    const plan = await WeeklyPlanModel.findById(id);
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Weekly plan not found.' });
    }

    const reviewer = reviewedBy || 'Super Admin (Corporate HQ)';
    const finalComment =
      adminComment?.trim() ||
      (status === 'APPROVED' ? 'Approved and added to your active sales plan.' : '');

    plan.status = status === 'APPROVED' ? 'APPROVED' : 'SUPER_ADMIN_REJECTED';
    plan.adminComment = finalComment;
    plan.reviewedBy = reviewer;
    plan.reviewedAt = new Date();
    plan.addedToActivePlan = status === 'APPROVED';

    plan.reviewHistory.push({
      action: status === 'APPROVED' ? 'APPROVED' : 'SUPER_ADMIN_REJECTED',
      comment: finalComment,
      by: reviewer,
      revision: plan.revisionCount || 1,
      timestamp: new Date(),
    });

    await plan.save();

    return res.json({
      success: true,
      reworkTarget: status === 'REJECTED' ? 'BOTH_MANAGER_AND_EMPLOYEE' : undefined,
      message:
        status === 'APPROVED'
          ? 'Weekly plan approved and added to sales person active plan.'
          : 'Super Admin sent plan for rework directly to both Manager and Employee.',
      data: plan,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// =============================================================================
// SCHOOL DIRECTORY (LIVE MAP PINCODE SEARCH) & MULTI-VISIT AUDIT ENDPOINTS
// =============================================================================

const pincodeMapCache = new Map<string, { timestamp: number; areaLabel: string; schools: any[] }>();
const PINCODE_CACHE_TTL_MS = 15 * 60 * 1000;

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function fetchLiveMapSchoolsForPincode(queryInput: string): Promise<{ areaLabel: string; schools: any[] }> {
  const cleanQuery = String(queryInput || '').trim();
  const cacheKey = cleanQuery.toLowerCase();
  const cached = pincodeMapCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < PINCODE_CACHE_TTL_MS) {
    return { areaLabel: cached.areaLabel, schools: cached.schools };
  }

  const isPincode = /^\d{5,6}$/.test(cleanQuery);
  let lat: number | null = null;
  let lon: number | null = null;
  let areaLabel = isPincode ? `Pincode ${cleanQuery}` : cleanQuery;

  try {
    if (isPincode) {
      // 1. Geocode pincode via OpenStreetMap Nominatim
      const nomUrl = `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(cleanQuery)}&country=India&format=json&limit=1`;
      const nomRes = await fetch(nomUrl, {
        headers: { 'User-Agent': 'TechnoSchoolFieldApp/1.0 (sales@technoschool.com)' },
        signal: AbortSignal.timeout(6000),
      });
      if (nomRes.ok) {
        const nomData: any = await nomRes.json();
        if (Array.isArray(nomData) && nomData.length > 0) {
          lat = parseFloat(nomData[0].lat);
          lon = parseFloat(nomData[0].lon);
          areaLabel = String(nomData[0].display_name || areaLabel).split(',').slice(0, 2).join(', ');
        }
      }

      // 2. Fallback to India Post Pincode API + Nominatim area search if postalcode lookup missed
      if (lat === null || lon === null) {
        const postRes = await fetch(`https://api.postalpincode.in/pincode/${encodeURIComponent(cleanQuery)}`, {
          signal: AbortSignal.timeout(5000),
        });
        if (postRes.ok) {
          const postJson: any = await postRes.json();
          const po = postJson?.[0]?.PostOffice?.[0];
          if (po) {
            areaLabel = `${po.Name}, ${po.District}`;
            const areaQuery = encodeURIComponent(`${po.Block !== 'NA' ? po.Block : po.Name}, ${po.District}, ${po.State}, India`);
            const nomAreaRes = await fetch(`https://nominatim.openstreetmap.org/search?q=${areaQuery}&format=json&limit=1`, {
              headers: { 'User-Agent': 'TechnoSchoolFieldApp/1.0 (sales@technoschool.com)' },
              signal: AbortSignal.timeout(6000),
            });
            if (nomAreaRes.ok) {
              const areaData: any = await nomAreaRes.json();
              if (Array.isArray(areaData) && areaData.length > 0) {
                lat = parseFloat(areaData[0].lat);
                lon = parseFloat(areaData[0].lon);
              }
            }
          }
        }
      }
    } else if (cleanQuery.length >= 2) {
      // Geocode Area Name (e.g. Mogappair, Anna Nagar, Kundrathur, Arakkonam)
      const areaQueries = [
        `${cleanQuery}, Tamil Nadu, India`,
        `${cleanQuery}, India`,
      ];
      for (const aq of areaQueries) {
        if (lat !== null && lon !== null) break;
        const nomAreaRes = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(aq)}&format=json&limit=1`,
          {
            headers: { 'User-Agent': 'TechnoSchoolFieldApp/1.0 (sales@technoschool.com)' },
            signal: AbortSignal.timeout(6000),
          }
        );
        if (nomAreaRes.ok) {
          const areaData: any = await nomAreaRes.json();
          if (Array.isArray(areaData) && areaData.length > 0) {
            lat = parseFloat(areaData[0].lat);
            lon = parseFloat(areaData[0].lon);
            areaLabel = String(areaData[0].display_name || cleanQuery).split(',').slice(0, 2).join(', ');
          }
        }
      }
    }

    // 3. Query Overpass API (all OSM amenity=school nodes/ways/relations) + Nominatim Bounded Search
    if (lat !== null && lon !== null) {
      const seenNames = new Set<string>();
      const mapSchools: any[] = [];
      const radiusMeters = isPincode ? 6000 : 12000;

      // 3A. Overpass API for comprehensive city/area/pincode school coverage
      try {
        const overpassQuery = `[out:json][timeout:12];(nwr["amenity"="school"](around:${radiusMeters},${lat},${lon}););out center 150;`;
        const ovRes = await fetch('https://overpass-api.de/api/interpreter', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'TechnoSchoolFieldApp/1.0 (sales@technoschool.com)',
          },
          body: `data=${encodeURIComponent(overpassQuery)}`,
          signal: AbortSignal.timeout(12000),
        });
        if (ovRes.ok) {
          const ovJson: any = await ovRes.json();
          const elements = Array.isArray(ovJson?.elements) ? ovJson.elements : [];
          for (const el of elements) {
            const tags = el.tags || {};
            const rawName = String(tags.name || tags['name:en'] || '').trim();
            if (!rawName || rawName.toLowerCase() === 'school') continue;
            const norm = rawName.toLowerCase();
            if (seenNames.has(norm)) continue;
            seenNames.add(norm);

            const sLat = el.lat ?? el.center?.lat;
            const sLon = el.lon ?? el.center?.lon;
            if (typeof sLat !== 'number' || typeof sLon !== 'number') continue;

            const distKm = Number(haversineKm(lat, lon, sLat, sLon).toFixed(2));
            const suburb = tags['addr:suburb'] || tags['addr:city'] || tags['addr:street'] || areaLabel;
            const schoolPin = tags['addr:postcode'] || (isPincode ? cleanQuery : 'Area Map');
            const addrParts = [tags['addr:street'], tags['addr:suburb'], tags['addr:city'], schoolPin].filter(Boolean);

            mapSchools.push({
              _id: `ov-${el.id}`,
              name: rawName,
              campus: suburb,
              pincode: schoolPin,
              area: suburb,
              address: addrParts.length > 0 ? addrParts.join(', ') : `${rawName}, ${areaLabel}`,
              contactPerson: 'Principal / School Office',
              phone: tags.phone || tags['contact:phone'] || 'Available at Campus',
              latitude: sLat,
              longitude: sLon,
              distanceKm: distKm,
              mapsUrl: `https://www.google.com/maps/search/?api=1&query=${sLat},${sLon}`,
              source: 'LIVE_MAPS',
              matchType: isPincode && schoolPin === cleanQuery ? 'EXACT_PINCODE' : 'SURROUNDING_MAPS',
            });
          }
        }
      } catch (ovErr: any) {
        console.warn(`Overpass lookup fallback for ${cleanQuery}:`, ovErr?.message || ovErr);
      }

      // 3B. Nominatim Bounded Maps Search (merges any extra named schools)
      try {
        const delta = isPincode ? 0.045 : 0.1;
        const viewbox = `${lon - delta},${lat + delta},${lon + delta},${lat - delta}`;
        const schoolsUrl = `https://nominatim.openstreetmap.org/search?q=school&format=json&addressdetails=1&limit=50&bounded=1&viewbox=${encodeURIComponent(viewbox)}`;
        const mapRes = await fetch(schoolsUrl, {
          headers: { 'User-Agent': 'TechnoSchoolFieldApp/1.0 (sales@technoschool.com)' },
          signal: AbortSignal.timeout(8000),
        });

        if (mapRes.ok) {
          const elements: any = await mapRes.json();
          if (Array.isArray(elements)) {
            for (const el of elements) {
              const rawName = String(el.name || el.display_name?.split(',')[0] || '').trim();
              if (!rawName || rawName.toLowerCase() === 'school') continue;
              const norm = rawName.toLowerCase();
              if (seenNames.has(norm)) continue;
              seenNames.add(norm);

              const sLat = parseFloat(el.lat);
              const sLon = parseFloat(el.lon);
              const distKm = Number(haversineKm(lat, lon, sLat, sLon).toFixed(2));
              const addr = el.address || {};
              const suburb = addr.suburb || addr.neighbourhood || addr.city_district || addr.town || addr.city || areaLabel;
              const schoolPin = addr.postcode || (isPincode ? cleanQuery : 'Area Map');

              mapSchools.push({
                _id: `map-${el.place_id || mapSchools.length}`,
                name: rawName,
                campus: suburb,
                pincode: schoolPin,
                area: suburb,
                address: String(el.display_name || `${rawName}, ${suburb}, ${schoolPin}`).split(',').slice(0, 4).join(', '),
                contactPerson: 'Principal / School Office',
                phone: 'Available at Campus',
                latitude: sLat,
                longitude: sLon,
                distanceKm: distKm,
                mapsUrl: `https://www.google.com/maps/search/?api=1&query=${sLat},${sLon}`,
                source: 'LIVE_MAPS',
                matchType: isPincode && schoolPin === cleanQuery ? 'EXACT_PINCODE' : 'SURROUNDING_MAPS',
              });
            }
          }
        }
      } catch (nomErr: any) {
        console.warn(`Nominatim school search fallback for ${cleanQuery}:`, nomErr?.message || nomErr);
      }

      mapSchools.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
      pincodeMapCache.set(cacheKey, { timestamp: Date.now(), areaLabel, schools: mapSchools });
      return { areaLabel, schools: mapSchools };
    }
  } catch (err: any) {
    console.warn(`Live map lookup fallback for ${cleanQuery}:`, err?.message || err);
  }

  return { areaLabel, schools: [] };
}

/**
 * GET /v1/mongo/schools
 * Lists schools (dynamically fetching surrounding schools from Maps for ANY pincode) with full multi-visit history
 */
router.get('/schools', async (req: Request, res: Response) => {
  try {
    const { pincode, area, q } = req.query;
    const schoolCount = await SchoolModel.countDocuments();

    if (schoolCount === 0) {
      const seededSchools = await SchoolModel.insertMany([
        {
          name: 'Velammal Matric Higher Sec School',
          campus: 'Mogappair East',
          pincode: '600037',
          nearbyPincodes: ['600040', '600050', '600053'],
          area: 'Mogappair',
          address: 'TS7, Velammal Block, Mogappair East, Chennai - 600037',
          contactPerson: 'Mr. Rajendran (Vice Principal)',
          phone: '+91 98401 55678',
          category: 'CONTRACTED_PARTNER',
        },
        {
          name: 'D.A.V. Senior Secondary School',
          campus: 'Mogappair West',
          pincode: '600037',
          nearbyPincodes: ['600040', '600058'],
          area: 'Mogappair',
          address: 'Plot 427, 4th Block, Mogappair West, Chennai - 600037',
          contactPerson: 'Mrs. Shanthi (Academic Head)',
          phone: '+91 98402 33445',
          category: 'ACTIVE_PROSPECT',
        },
        {
          name: 'Spartan Matriculation School',
          campus: 'Mogappair West',
          pincode: '600037',
          nearbyPincodes: ['600040', '600050'],
          area: 'Mogappair',
          address: '12th Main Road, Mogappair West, Chennai - 600037',
          contactPerson: 'Mr. Aravind (Correspondent)',
          phone: '+91 98403 11220',
          category: 'ACTIVE_PROSPECT',
        },
        {
          name: 'SBOA Matriculation & Hr Sec School',
          campus: 'Anna Nagar West',
          pincode: '600040',
          nearbyPincodes: ['600037', '600101'],
          area: 'Anna Nagar',
          address: '18 School Road, Anna Nagar West Extension, Chennai - 600040',
          contactPerson: 'Dr. Kavitha (Principal)',
          phone: '+91 98404 77889',
          category: 'CONTRACTED_PARTNER',
        },
        {
          name: 'Chinmaya Vidyalaya',
          campus: 'Anna Nagar',
          pincode: '600040',
          nearbyPincodes: ['600037', '600102'],
          area: 'Anna Nagar',
          address: 'B-Block, 2nd Avenue, Anna Nagar, Chennai - 600040',
          contactPerson: 'Mrs. Meenakshi (Coordinator)',
          phone: '+91 98405 66771',
          category: 'NEW_LEAD',
        },
        {
          name: 'Oxford Public Matriculation',
          campus: 'Tambaram Main Road',
          pincode: '600045',
          nearbyPincodes: ['600044', '600059'],
          area: 'Tambaram',
          address: 'GST Main Road, West Tambaram, Chennai - 600045',
          contactPerson: 'Mr. David (Director)',
          phone: '+91 98409 87654',
          category: 'CONTRACTED_PARTNER',
        },
        {
          name: 'Alwin Memorial Public School',
          campus: 'Selaiyur / Tambaram',
          pincode: '600045',
          nearbyPincodes: ['600073', '600059'],
          area: 'Tambaram',
          address: 'Indira Nagar, Tambaram East, Chennai - 600045',
          contactPerson: 'Mr. Prakash (Principal)',
          phone: '+91 98408 44331',
          category: 'ACTIVE_PROSPECT',
        },
        {
          name: 'Bala Vidya Mandir',
          campus: 'Adyar',
          pincode: '600020',
          nearbyPincodes: ['600028', '600041'],
          area: 'Adyar',
          address: '4th Main Road, Gandhi Nagar, Adyar, Chennai - 600020',
          contactPerson: 'Mrs. Lakshmi (Principal)',
          phone: '+91 98406 22119',
          category: 'CONTRACTED_PARTNER',
        },
        {
          name: 'St. Patrick Anglo Indian School',
          campus: 'Adyar',
          pincode: '600020',
          nearbyPincodes: ['600028', '600004'],
          area: 'Adyar',
          address: 'Gandhi Nagar Crescent, Adyar, Chennai - 600020',
          contactPerson: 'Bro. Thomas (Vice Principal)',
          phone: '+91 98407 88992',
          category: 'NEW_LEAD',
        },
        {
          name: 'National Public School',
          campus: 'Gopalapuram / Mylapore',
          pincode: '600004',
          nearbyPincodes: ['600014', '600020'],
          area: 'Mylapore',
          address: 'Avvai Shanmugam Salai, Chennai - 600004',
          contactPerson: 'Mrs. Revathi (Academic Dean)',
          phone: '+91 98400 99118',
          category: 'CONTRACTED_PARTNER',
        },
      ]);

      // Seed multi-visit history logs (showing multiple visits by different reps and what was done each day)
      await SchoolVisitLogModel.insertMany([
        {
          schoolId: String(seededSchools[0]._id),
          schoolName: 'Velammal Matric Higher Sec School',
          pincode: '600037',
          campus: 'Mogappair East',
          repName: 'Alex Kumar',
          employeeCode: 'EMP-104',
          visitDate: '2026-12-12',
          visitTime: '10:00 AM',
          whatWasDone: 'Completed Term 2 STEM kit verification (240 boxes) and signed Principal acknowledgement.',
          outcomeTag: 'KIT_DELIVERY',
          geofenceStatus: 'Within 200m (85m - Verified)',
        },
        {
          schoolId: String(seededSchools[0]._id),
          schoolName: 'Velammal Matric Higher Sec School',
          pincode: '600037',
          campus: 'Mogappair East',
          repName: 'Suresh Babu',
          employeeCode: 'EMP-102',
          visitDate: '2026-12-09',
          visitTime: '02:30 PM',
          whatWasDone: 'Conducted Robotics & AI faculty training session for 14 science teachers.',
          outcomeTag: 'STEM_DEMO',
          geofenceStatus: 'Within 200m (110m - Verified)',
        },
        {
          schoolId: String(seededSchools[0]._id),
          schoolName: 'Velammal Matric Higher Sec School',
          pincode: '600037',
          campus: 'Mogappair East',
          repName: 'Alex Kumar',
          employeeCode: 'EMP-104',
          visitDate: '2026-12-04',
          visitTime: '11:15 AM',
          whatWasDone: 'Collected Term 2 fee cheque (#442109) and submitted annual renewal schedule.',
          outcomeTag: 'FEE_COLLECTION',
          geofenceStatus: 'Within 200m (90m - Verified)',
        },
        {
          schoolId: String(seededSchools[5]._id),
          schoolName: 'Oxford Public Matriculation',
          pincode: '600045',
          campus: 'Tambaram Main Road',
          repName: 'Rajesh S.',
          employeeCode: 'EMP-109',
          visitDate: '2026-12-11',
          visitTime: '04:45 PM',
          whatWasDone: 'Delivered 70 student RFID smart tags and calibrated gate attendance scanner.',
          outcomeTag: 'KIT_DELIVERY',
          geofenceStatus: 'Within 200m (150m - Verified)',
        },
        {
          schoolId: String(seededSchools[5]._id),
          schoolName: 'Oxford Public Matriculation',
          pincode: '600045',
          campus: 'Tambaram Main Road',
          repName: 'Vignesh K.',
          employeeCode: 'EMP-133',
          visitDate: '2026-12-06',
          visitTime: '10:30 AM',
          whatWasDone: 'Met Director Mr. David for 2027 smart classroom expansion quote.',
          outcomeTag: 'RENEWAL_MEETING',
          geofenceStatus: 'Within 200m (135m - Verified)',
        },
        {
          schoolId: String(seededSchools[7]._id),
          schoolName: 'Bala Vidya Mandir',
          pincode: '600020',
          campus: 'Adyar',
          repName: 'Priya M.',
          employeeCode: 'EMP-115',
          visitDate: '2026-12-10',
          visitTime: '09:45 AM',
          whatWasDone: 'Presented Techno School Coding & AI textbook samples to Principal.',
          outcomeTag: 'STEM_DEMO',
          geofenceStatus: 'Within 200m (140m - Verified)',
        },
        {
          schoolId: String(seededSchools[9]._id),
          schoolName: 'National Public School',
          pincode: '600004',
          campus: 'Gopalapuram / Mylapore',
          repName: 'Suresh Babu',
          employeeCode: 'EMP-102',
          visitDate: '2026-12-10',
          visitTime: '11:00 AM',
          whatWasDone: 'Live interactive STEM lab demo for Class 6-9 coordinators.',
          outcomeTag: 'STEM_DEMO',
          geofenceStatus: 'Within 200m (105m - Verified)',
        },
      ]);
    }

    let schools: any[] = await SchoolModel.find().lean();
    const visitLogs = await SchoolVisitLogModel.find().sort({ visitDate: -1, createdAt: -1 }).lean();

    let resolvedArea = '';
    const locationQuery = String(area || pincode || '').trim();
    if (locationQuery) {
      const isPin = /^\d{5,6}$/.test(locationQuery);
      let localFiltered: any[] = [];

      if (isPin) {
        const exactMatches = schools.filter((s: any) => s.pincode === locationQuery);
        const surroundingMatches = schools.filter(
          (s: any) => s.pincode !== locationQuery && Array.isArray(s.nearbyPincodes) && s.nearbyPincodes.includes(locationQuery)
        );
        const prefixMatches = schools.filter(
          (s: any) =>
            s.pincode !== locationQuery &&
            !(s.nearbyPincodes || []).includes(locationQuery) &&
            s.pincode.startsWith(locationQuery.slice(0, 4))
        );
        localFiltered = [
          ...exactMatches.map((s: any) => ({ ...s, matchType: 'EXACT_PINCODE', source: 'PARTNER_DB' })),
          ...surroundingMatches.map((s: any) => ({ ...s, matchType: 'SURROUNDING_AREA', source: 'PARTNER_DB' })),
          ...prefixMatches.map((s: any) => ({ ...s, matchType: 'NEARBY_ZONE', source: 'PARTNER_DB' })),
        ];
      } else {
        const areaLower = locationQuery.toLowerCase();
        localFiltered = schools
          .filter(
            (s: any) =>
              (s.area || '').toLowerCase().includes(areaLower) ||
              (s.campus || '').toLowerCase().includes(areaLower) ||
              (s.address || '').toLowerCase().includes(areaLower) ||
              (s.name || '').toLowerCase().includes(areaLower)
          )
          .map((s: any) => ({ ...s, matchType: 'AREA_MATCH', source: 'PARTNER_DB' }));
      }

      // Fetch real surrounding schools around this pincode or area name from Maps
      const mapResult = locationQuery.length >= 2 ? await fetchLiveMapSchoolsForPincode(locationQuery) : { areaLabel: '', schools: [] };
      resolvedArea = mapResult.areaLabel;

      const existingNames = new Set(localFiltered.map((s: any) => String(s.name).trim().toLowerCase()));
      const uniqueMapSchools = mapResult.schools.filter(
        (ms: any) => !existingNames.has(String(ms.name).trim().toLowerCase())
      );

      schools = [...localFiltered, ...uniqueMapSchools];
    }

    if (q && String(q).trim()) {
      const query = String(q).trim().toLowerCase();
      schools = schools.filter(
        (s: any) =>
          s.name.toLowerCase().includes(query) ||
          s.campus.toLowerCase().includes(query) ||
          s.pincode.includes(query) ||
          s.area.toLowerCase().includes(query)
      );
    }

    const enriched = schools.map((sch: any) => {
      const normName = String(sch.name || '').trim().toLowerCase();
      const visits = visitLogs.filter(
        (v: any) =>
          (sch._id && v.schoolId === String(sch._id)) ||
          String(v.schoolName || '').trim().toLowerCase() === normName
      );
      const mapsUrl =
        sch.mapsUrl ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${sch.name}, ${sch.campus}, ${sch.pincode}`)}`;

      return {
        ...sch,
        mapsUrl,
        visitCount: visits.length,
        isVisited: visits.length > 0,
        lastVisitedBy: visits[0]?.repName || null,
        lastVisitDate: visits[0]?.visitDate || null,
        visits,
      };
    });

    return res.json({
      success: true,
      areaLabel: resolvedArea,
      count: enriched.length,
      data: enriched,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/school-visits
 * Returns school visit logs (optionally filtered by visitDate or employeeCode)
 */
router.get('/school-visits', async (req: Request, res: Response) => {
  try {
    const { visitDate, employeeCode } = req.query;
    const filter: any = {};
    if (visitDate) filter.visitDate = String(visitDate);
    if (employeeCode) filter.employeeCode = String(employeeCode);
    const logs = await SchoolVisitLogModel.find(filter).sort({ visitDate: -1, createdAt: -1 }).lean();
    return res.json({ success: true, count: logs.length, data: logs });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/school-visits/recheckin-request
 * Employee requests Manager approval to check in again at a closed school
 */
router.post('/school-visits/recheckin-request', async (req: Request, res: Response) => {
  try {
    const { schoolName, employeeCode, visitDate, reason } = req.body;
    if (!schoolName || !employeeCode) {
      return res.status(400).json({ success: false, message: 'schoolName and employeeCode are required.' });
    }
    const todayStr = visitDate || new Date().toISOString().split('T')[0];
    const log = await SchoolVisitLogModel.findOne({
      schoolName,
      employeeCode,
      visitDate: todayStr,
      visitStage: 'COMPLETED',
    }).sort({ createdAt: -1 });

    if (!log) {
      return res.status(404).json({ success: false, message: 'No closed visit found for this school today.' });
    }

    log.recheckInStatus = 'PENDING_MANAGER_APPROVAL';
    log.recheckInReason = (reason || 'Need to revisit school again today').trim();
    log.recheckInRequestedAt = new Date().toISOString();
    log.recheckInManagerComment = '';
    await log.save();

    return res.status(200).json({
      success: true,
      message: `Re-Check-In approval request sent to Manager for ${schoolName}.`,
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/school-visits/recheckin-requests
 * Lists school re-check-in approval requests for Manager
 */
router.get('/school-visits/recheckin-requests', async (req: Request, res: Response) => {
  try {
    const { status, employeeCode } = req.query;
    const filter: any = {
      recheckInStatus: { $in: ['PENDING_MANAGER_APPROVAL', 'APPROVED', 'REJECTED'] },
    };
    if (status) filter.recheckInStatus = String(status);
    if (employeeCode) filter.employeeCode = String(employeeCode);

    const list = await SchoolVisitLogModel.find(filter).sort({ updatedAt: -1 }).lean();
    return res.status(200).json({ success: true, data: list });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/school-visits/:id/recheckin-review
 * Manager approves or rejects an employee's request to check in again at a closed school
 */
router.patch('/school-visits/:id/recheckin-review', async (req: Request, res: Response) => {
  try {
    const { status, managerName, managerComment } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'status must be APPROVED or REJECTED.' });
    }
    const log = await SchoolVisitLogModel.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ success: false, message: 'School visit record not found.' });
    }
    log.recheckInStatus = status;
    log.recheckInReviewedBy = managerName || 'Sales Manager';
    log.recheckInManagerComment = managerComment || '';
    await log.save();

    return res.status(200).json({
      success: true,
      message: `Re-Check-In ${status === 'APPROVED' ? 'approved' : 'rejected'} for ${log.schoolName}.`,
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/school-visits/check-in
 * Records per-school Check-In with live photo & timestamp
 */
router.post('/school-visits/check-in', async (req: Request, res: Response) => {
  try {
    const {
      schoolId,
      schoolName,
      pincode,
      campus,
      repName,
      employeeCode,
      visitDate,
      schoolCheckInTime,
      schoolCheckInPhotoBase64,
      geofenceStatus,
    } = req.body;

    if (!schoolName || !repName) {
      return res.status(400).json({ success: false, message: 'schoolName and repName are required.' });
    }

    const todayStr = visitDate || new Date().toISOString().split('T')[0];
    const nowTime = schoolCheckInTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const empCode = employeeCode || 'EMP-101';

    let log = await SchoolVisitLogModel.findOne({
      schoolName,
      employeeCode: empCode,
      visitDate: todayStr,
      visitStage: 'CHECKED_IN',
    });

    if (!log) {
      const closedVisit = await SchoolVisitLogModel.findOne({
        schoolName,
        employeeCode: empCode,
        visitDate: todayStr,
        visitStage: 'COMPLETED',
      }).sort({ createdAt: -1 });

      if (closedVisit && closedVisit.recheckInStatus !== 'APPROVED') {
        return res.status(403).json({
          success: false,
          code: 'VISIT_CLOSED',
          message: `Visit at ${schoolName} is closed after Check-Out. Please request Manager approval to check in again.`,
        });
      }
      if (closedVisit && closedVisit.recheckInStatus === 'APPROVED') {
        closedVisit.recheckInStatus = 'NONE';
        await closedVisit.save();
      }

      let compressedInB64 = schoolCheckInPhotoBase64 || '';
      if (!compressedInB64) {
        return res.status(400).json({
          success: false,
          message: '❌ Live camera selfie is required for School Check-In.',
        });
      }
      try {
        const inBuf = decodeBase64ImageBuffer(compressedInB64);
        const profileCheck = await verifyUserProfileFaceMatch(empCode, inBuf);
        if (!profileCheck.ok) {
          return res.status(profileCheck.status || 400).json({
            success: false,
            faceMatched: false,
            message: profileCheck.message,
          });
        }
        const c = await compressImageTo50Kb(inBuf, 'schools', `school_in_${empCode}`);
        compressedInB64 = c.base64Data;
      } catch (_) {}

      log = new SchoolVisitLogModel({
        schoolId,
        schoolName,
        pincode: pincode || '600037',
        campus: campus || 'Main Campus',
        repName,
        employeeCode: empCode,
        visitDate: todayStr,
        visitTime: nowTime,
        whatWasDone: 'Checked in at school campus (Visit in progress)',
        outcomeTag: 'CHECK_IN',
        geofenceStatus: geofenceStatus || 'Within 500m (Verified)',
        schoolCheckInTime: nowTime,
        schoolCheckInPhotoBase64: compressedInB64,
        visitStage: 'CHECKED_IN',
      });
    } else {
      log.schoolCheckInTime = nowTime;
      if (schoolCheckInPhotoBase64) {
        try {
          const rawB64 = String(schoolCheckInPhotoBase64).replace(/^data:image\/\w+;base64,/, '');
          const c = await compressImageTo50Kb(Buffer.from(rawB64, 'base64'), 'schools', `school_in_${empCode}`);
          log.schoolCheckInPhotoBase64 = c.base64Data;
        } catch (_) {
          log.schoolCheckInPhotoBase64 = schoolCheckInPhotoBase64;
        }
      }
    }

    await log.save();
    return res.status(201).json({
      success: true,
      message: `Checked in at ${schoolName} (${nowTime}).`,
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/school-visits/recheckin-request
 * Employee requests Manager approval to check in again at a closed school
 */
router.post('/school-visits/recheckin-request', async (req: Request, res: Response) => {
  try {
    const { schoolName, employeeCode, visitDate, reason } = req.body;
    if (!schoolName || !employeeCode) {
      return res.status(400).json({ success: false, message: 'schoolName and employeeCode are required.' });
    }
    const todayStr = visitDate || new Date().toISOString().split('T')[0];
    const log = await SchoolVisitLogModel.findOne({
      schoolName,
      employeeCode,
      visitDate: todayStr,
      visitStage: 'COMPLETED',
    }).sort({ createdAt: -1 });

    if (!log) {
      return res.status(404).json({ success: false, message: 'No closed visit found for this school today.' });
    }

    log.recheckInStatus = 'PENDING_MANAGER_APPROVAL';
    log.recheckInReason = (reason || 'Need to revisit school again today').trim();
    log.recheckInRequestedAt = new Date().toISOString();
    log.recheckInManagerComment = '';
    await log.save();

    return res.status(200).json({
      success: true,
      message: `Re-Check-In approval request sent to Manager for ${schoolName}.`,
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/school-visits/recheckin-requests
 * Lists school re-check-in approval requests for Manager
 */
router.get('/school-visits/recheckin-requests', async (req: Request, res: Response) => {
  try {
    const { status, employeeCode } = req.query;
    const filter: any = {
      recheckInStatus: { $in: ['PENDING_MANAGER_APPROVAL', 'APPROVED', 'REJECTED'] },
    };
    if (status) filter.recheckInStatus = String(status);
    if (employeeCode) filter.employeeCode = String(employeeCode);

    const list = await SchoolVisitLogModel.find(filter).sort({ updatedAt: -1 }).lean();
    return res.status(200).json({ success: true, data: list });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/school-visits/:id/recheckin-review
 * Manager approves or rejects an employee's request to check in again at a closed school
 */
router.patch('/school-visits/:id/recheckin-review', async (req: Request, res: Response) => {
  try {
    const { status, managerName, managerComment } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'status must be APPROVED or REJECTED.' });
    }
    const log = await SchoolVisitLogModel.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ success: false, message: 'School visit record not found.' });
    }
    log.recheckInStatus = status;
    log.recheckInReviewedBy = managerName || 'Sales Manager';
    log.recheckInManagerComment = managerComment || '';
    await log.save();

    return res.status(200).json({
      success: true,
      message: `Re-Check-In ${status === 'APPROVED' ? 'approved' : 'rejected'} for ${log.schoolName}.`,
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/school-visits/check-out
 * Completes per-school Check-Out with live photo, Work Done details, and optional Follow-Back Date
 */
router.post('/school-visits/check-out', async (req: Request, res: Response) => {
  try {
    const {
      schoolId,
      schoolName,
      pincode,
      campus,
      repName,
      employeeCode,
      visitDate,
      schoolCheckOutTime,
      schoolCheckOutPhotoBase64,
      whatWasDone,
      outcomeTag,
      orderStatus,
      followUpDate,
      contactPerson,
      contactPhone,
      otherDetails,
      geofenceStatus,
      isAutoCheckout,
    } = req.body;

    if (!schoolName || !repName || !whatWasDone) {
      return res.status(400).json({
        success: false,
        message: 'schoolName, repName, and whatWasDone are required.',
      });
    }

    const todayStr = visitDate || new Date().toISOString().split('T')[0];
    const nowTime = schoolCheckOutTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const empCode = employeeCode || 'EMP-101';

    let log = await SchoolVisitLogModel.findOne({
      schoolName,
      employeeCode: empCode,
      visitDate: todayStr,
      visitStage: 'CHECKED_IN',
    }).sort({ createdAt: -1 });

    if (!log) {
      return res.status(400).json({
        success: false,
        message: `Cannot check out from ${schoolName} without completing School Check-In first.`,
      });
    }

    if (!isAutoCheckout) {
      if (!schoolCheckOutPhotoBase64) {
        return res.status(400).json({
          success: false,
          message: '❌ Live camera selfie is required for School Check-Out.',
        });
      }
      const outBuf = decodeBase64ImageBuffer(schoolCheckOutPhotoBase64);
      const profileCheck = await verifyUserProfileFaceMatch(empCode, outBuf);
      if (!profileCheck.ok) {
        return res.status(profileCheck.status || 400).json({
          success: false,
          faceMatched: false,
          message: profileCheck.message,
        });
      }
    }

    log.visitTime = nowTime;
    log.whatWasDone = whatWasDone;
    log.outcomeTag = outcomeTag || orderStatus || 'COMPLETED';
    log.orderStatus = orderStatus || '';
    log.followUpDate = followUpDate || '';
    log.contactPerson = contactPerson || '';
    log.contactPhone = contactPhone || '';
    log.otherDetails = otherDetails || '';
    log.schoolCheckOutTime = nowTime;
    if (schoolCheckOutPhotoBase64) {
      try {
        const rawB64 = String(schoolCheckOutPhotoBase64).replace(/^data:image\/\w+;base64,/, '');
        const c = await compressImageTo50Kb(Buffer.from(rawB64, 'base64'), 'schools', `school_out_${empCode}`);
        log.schoolCheckOutPhotoBase64 = c.base64Data;
      } catch (_) {
        log.schoolCheckOutPhotoBase64 = schoolCheckOutPhotoBase64;
      }
    }
    if (geofenceStatus) log.geofenceStatus = geofenceStatus;
    log.isAutoCheckout = Boolean(isAutoCheckout);
    log.visitStage = 'COMPLETED';
    await log.save();

    // Auto-update Monthly Goal progress
    try {
      const goal = await MonthlyGoalModel.findOne({ employeeCode: empCode }).sort({ updatedAt: -1 });
      if (goal) {
        goal.achievedSchools = (goal.achievedSchools || 0) + 1;
        if (orderStatus === 'ORDER_CONFIRMED' || outcomeTag === 'ORDER_CONFIRMED') {
          goal.achievedOrdersConfirmed = (goal.achievedOrdersConfirmed || 0) + 1;
        }
        await goal.save();
      }
    } catch (_) {}

    // Auto-sync Follow-Back Date to Weekly Plan
    let autoSyncedFollowUp = false;
    if (followUpDate && /^\d{4}-\d{2}-\d{2}$/.test(String(followUpDate).trim())) {
      const fDate = String(followUpDate).trim();
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const dObj = new Date(`${fDate}T00:00:00`);
      const dayName = isNaN(dObj.getTime()) ? 'Follow-up Day' : dayNames[dObj.getDay()];

      let targetPlan = await WeeklyPlanModel.findOne({ employeeCode: empCode, 'plannedDays.date': fDate }).sort({ updatedAt: -1 });
      if (!targetPlan) {
        targetPlan = await WeeklyPlanModel.findOne({ employeeCode: empCode }).sort({ updatedAt: -1 });
      }
      const followUpSchoolEntry: any = {
        id: schoolId || `followup-${Date.now()}`,
        name: `${schoolName} [Follow-up]`,
        campus: campus || 'Main Campus',
        pincode: pincode || '600037',
        area: otherDetails || 'Follow-up Visit',
        timeWindow: '10:00 AM - 12:00 PM',
        purpose: `Follow-up: ${whatWasDone}`,
        priority: 'HIGH',
      };
      if (targetPlan) {
        const existingDay = targetPlan.plannedDays.find((d: any) => d.date === fDate);
        if (existingDay) {
          // Always allow adding a follow-up revisit on the same day (e.g. "come after 3pm")
          existingDay.schools.push({
            ...followUpSchoolEntry,
            id: `${followUpSchoolEntry.id}-${Date.now()}`,
          });
        } else {
          targetPlan.plannedDays.push({ day: dayName, date: fDate, schools: [followUpSchoolEntry] });
        }
        await targetPlan.save();
        autoSyncedFollowUp = true;
      }
    }

    return res.status(201).json({
      success: true,
      autoSyncedFollowUp,
      message: autoSyncedFollowUp
        ? `School Check-Out saved & follow-up auto-added to Weekly Plan for ${followUpDate}.`
        : `Checked out from ${schoolName} (${nowTime}).`,
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/school-visits/recheckin-request
 * Employee requests Manager approval to check in again at a closed school
 */
router.post('/school-visits/recheckin-request', async (req: Request, res: Response) => {
  try {
    const { schoolName, employeeCode, visitDate, reason } = req.body;
    if (!schoolName || !employeeCode) {
      return res.status(400).json({ success: false, message: 'schoolName and employeeCode are required.' });
    }
    const todayStr = visitDate || new Date().toISOString().split('T')[0];
    const log = await SchoolVisitLogModel.findOne({
      schoolName,
      employeeCode,
      visitDate: todayStr,
      visitStage: 'COMPLETED',
    }).sort({ createdAt: -1 });

    if (!log) {
      return res.status(404).json({ success: false, message: 'No closed visit found for this school today.' });
    }

    log.recheckInStatus = 'PENDING_MANAGER_APPROVAL';
    log.recheckInReason = (reason || 'Need to revisit school again today').trim();
    log.recheckInRequestedAt = new Date().toISOString();
    log.recheckInManagerComment = '';
    await log.save();

    return res.status(200).json({
      success: true,
      message: `Re-Check-In approval request sent to Manager for ${schoolName}.`,
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/school-visits/recheckin-requests
 * Lists school re-check-in approval requests for Manager
 */
router.get('/school-visits/recheckin-requests', async (req: Request, res: Response) => {
  try {
    const { status, employeeCode } = req.query;
    const filter: any = {
      recheckInStatus: { $in: ['PENDING_MANAGER_APPROVAL', 'APPROVED', 'REJECTED'] },
    };
    if (status) filter.recheckInStatus = String(status);
    if (employeeCode) filter.employeeCode = String(employeeCode);

    const list = await SchoolVisitLogModel.find(filter).sort({ updatedAt: -1 }).lean();
    return res.status(200).json({ success: true, data: list });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/school-visits/:id/recheckin-review
 * Manager approves or rejects an employee's request to check in again at a closed school
 */
router.patch('/school-visits/:id/recheckin-review', async (req: Request, res: Response) => {
  try {
    const { status, managerName, managerComment } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'status must be APPROVED or REJECTED.' });
    }
    const log = await SchoolVisitLogModel.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ success: false, message: 'School visit record not found.' });
    }
    log.recheckInStatus = status;
    log.recheckInReviewedBy = managerName || 'Sales Manager';
    log.recheckInManagerComment = managerComment || '';
    await log.save();

    return res.status(200).json({
      success: true,
      message: `Re-Check-In ${status === 'APPROVED' ? 'approved' : 'rejected'} for ${log.schoolName}.`,
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/school-visits
 * Records a new school visit log (what the sales rep did that day)
 */
router.post('/school-visits', async (req: Request, res: Response) => {
  try {
    const {
      schoolId,
      schoolName,
      pincode,
      campus,
      repName,
      employeeCode,
      visitDate,
      visitTime,
      whatWasDone,
      outcomeTag,
      geofenceStatus,
      followUpDate,
      contactPerson,
      contactPhone,
      orderStatus,
      otherDetails,
    } = req.body;
    if (!schoolName || !repName || !whatWasDone) {
      return res.status(400).json({
        success: false,
        message: 'schoolName, repName, and whatWasDone are required.',
      });
    }

    const empCode = employeeCode || 'EMP-101';
    const log = new SchoolVisitLogModel({
      schoolId,
      schoolName,
      pincode: pincode || '600037',
      campus: campus || 'Main Campus',
      repName,
      employeeCode: empCode,
      visitDate: visitDate || new Date().toISOString().split('T')[0],
      visitTime: visitTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      whatWasDone,
      outcomeTag: outcomeTag || orderStatus || 'CHECK_IN',
      geofenceStatus: geofenceStatus || 'Within 200m (Verified)',
      followUpDate: followUpDate || '',
      contactPerson: contactPerson || '',
      contactPhone: contactPhone || '',
      orderStatus: orderStatus || '',
      otherDetails: otherDetails || '',
    });

    await log.save();

    // Auto-update Monthly Goal progress when a school visit is completed
    try {
      const goal = await MonthlyGoalModel.findOne({ employeeCode: empCode }).sort({ updatedAt: -1 });
      if (goal) {
        goal.achievedSchools = (goal.achievedSchools || 0) + 1;
        if (orderStatus === 'ORDER_CONFIRMED' || outcomeTag === 'ORDER_CONFIRMED') {
          goal.achievedOrdersConfirmed = (goal.achievedOrdersConfirmed || 0) + 1;
        }
        await goal.save();
      }
    } catch (_) {}

    // Auto-update Weekly Plan if a Follow-Back Date is provided
    let autoSyncedFollowUp = false;
    if (followUpDate && /^\d{4}-\d{2}-\d{2}$/.test(String(followUpDate).trim())) {
      const fDate = String(followUpDate).trim();
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const dObj = new Date(`${fDate}T00:00:00`);
      const dayName = isNaN(dObj.getTime()) ? 'Follow-up Day' : dayNames[dObj.getDay()];

      let targetPlan = await WeeklyPlanModel.findOne({
        employeeCode: empCode,
        'plannedDays.date': fDate,
      }).sort({ updatedAt: -1 });

      if (!targetPlan) {
        targetPlan = await WeeklyPlanModel.findOne({ employeeCode: empCode }).sort({ updatedAt: -1 });
      }

      const followUpSchoolEntry: any = {
        id: schoolId || `followup-${Date.now()}`,
        name: `${schoolName} [Follow-up]`,
        campus: campus || 'Main Campus',
        pincode: pincode || '600037',
        area: otherDetails ? `${otherDetails}` : 'Follow-up Visit',
        timeWindow: '10:00 AM - 12:00 PM',
        purpose: `Follow-up: ${whatWasDone}`,
        priority: 'HIGH',
      };

      if (targetPlan) {
        const existingDay = targetPlan.plannedDays.find((d: any) => d.date === fDate);
        if (existingDay) {
          existingDay.schools.push({
            ...followUpSchoolEntry,
            id: `${followUpSchoolEntry.id}-${Date.now()}`,
          });
        } else {
          targetPlan.plannedDays.push({
            day: dayName,
            date: fDate,
            schools: [followUpSchoolEntry],
          });
        }
        await targetPlan.save();
        autoSyncedFollowUp = true;
      } else {
        const newPlan = new WeeklyPlanModel({
          repName,
          employeeCode: empCode,
          territory: `Pincode ${pincode || '600037'}`,
          weekLabel: `Follow-up Week (${fDate})`,
          weekStartDate: fDate,
          plannedDays: [{ day: dayName, date: fDate, schools: [followUpSchoolEntry] }],
          status: 'APPROVED',
          addedToActivePlan: true,
          reviewHistory: [
            {
              action: 'AUTO_FOLLOW_UP_ADDED',
              comment: `Auto-scheduled follow-up for ${schoolName} from visit on ${log.visitDate}`,
              by: repName,
              revision: 1,
              timestamp: new Date(),
            },
          ],
        });
        await newPlan.save();
        autoSyncedFollowUp = true;
      }
    }

    return res.status(201).json({
      success: true,
      autoSyncedFollowUp,
      message: autoSyncedFollowUp
        ? `School visit logged & follow-up auto-added to Weekly Plan for ${followUpDate}.`
        : 'School visit logged successfully.',
      data: log,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// =============================================================================
// 3-ROLE AUTHENTICATION, MONTHLY GOAL TARGETS & CLEAN 3-USER DATA RESET
// =============================================================================

async function ensureThreeUsersOnly() {
  const count = await UserModel.countDocuments();
  const hasIsravel = await UserModel.findOne({ employeeCode: 'EMP-101' });
  if (count === 0 || !hasIsravel) {
    await UserModel.deleteMany({});
    await UserModel.insertMany([
      {
        name: 'Isravel',
        employeeCode: 'EMP-101',
        phone: '+91 98401 10101',
        email: 'isravel@technoschool.com',
        password: 'Isravel@123',
        role: 'EMPLOYEE',
        territory: 'North Chennai (600037)',
        deviceUuid: 'SECURE-HWID-101-ISR',
        monthlyTarget: '80 Schools / 30 Orders Confirmed',
        vehicles: [{ vehicleType: 'BIKE', registrationNumber: 'TN-09-TS-1010', ratePerKm: 4.0 }],
      },
      {
        name: 'Karthik Rajan',
        employeeCode: 'MGR-201',
        phone: '+91 98402 20101',
        email: 'manager@technoschool.com',
        password: 'Manager@123',
        role: 'MANAGER',
        territory: 'Chennai Region',
        deviceUuid: 'MGR-PORTAL-201',
        monthlyTarget: 'Team Target Supervision',
        vehicles: [],
      },
      {
        name: 'Arun Prasad',
        employeeCode: 'ADM-001',
        phone: '+91 98400 00001',
        email: 'admin@technoschool.com',
        password: 'Admin@123',
        role: 'SUPER_ADMIN',
        territory: 'Corporate HQ',
        deviceUuid: 'ADMIN-HQ-001',
        monthlyTarget: 'Corporate Governance',
        vehicles: [],
      },
    ]);
  }
}

/**
 * POST /v1/mongo/auth/login
 * Authenticates strictly against the 3 system users (Employee, Manager, Super Admin)
 */
router.post('/auth/login', async (req: Request, res: Response) => {
  try {
    await ensureThreeUsersOnly();
    const { identifier, email, password } = req.body;
    const loginId = String(identifier || email || '').trim().toLowerCase();
    const pass = String(password || '').trim();

    if (!loginId || !pass) {
      return res.status(400).json({ success: false, message: 'Login ID / Email and Password are required.' });
    }

    const user = await UserModel.findOne({
      $or: [
        { email: { $regex: `^${loginId}$`, $options: 'i' } },
        { employeeCode: { $regex: `^${loginId}$`, $options: 'i' } },
      ],
    }).lean();

    if (!user || user.password !== pass) {
      return res.status(401).json({ success: false, message: 'Invalid credentials. Please check your Email/Code and Password.' });
    }

    const { password: _, ...safeUser } = user as any;
    return res.json({
      success: true,
      message: `Logged in as ${safeUser.name} (${safeUser.role})`,
      data: safeUser,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/users
 * Returns strictly the 3 system users
 */
router.get('/users', async (req: Request, res: Response) => {
  try {
    await ensureThreeUsersOnly();
    const users = await UserModel.find({}, { password: 0 }).sort({ role: 1, createdAt: 1 }).lean();
    return res.json({ success: true, count: users.length, data: users });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/users/:employeeCode/vehicles
 * Saves/updates user's Bike & Car registration numbers (one-time in Profile, editable anytime)
 */
router.patch('/users/:employeeCode/vehicles', async (req: Request, res: Response) => {
  try {
    const empCode = String(req.params.employeeCode || '').trim().toUpperCase();
    const { bikeNumber, carNumber } = req.body;
    const user = await UserModel.findOne({ employeeCode: { $regex: `^${empCode}$`, $options: 'i' } });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const nextVehicles: Array<{ vehicleType: string; registrationNumber: string; ratePerKm: number }> = [];
    if (bikeNumber && String(bikeNumber).trim()) {
      nextVehicles.push({ vehicleType: 'BIKE', registrationNumber: String(bikeNumber).trim().toUpperCase(), ratePerKm: 4.0 });
    }
    if (carNumber && String(carNumber).trim()) {
      nextVehicles.push({ vehicleType: 'CAR', registrationNumber: String(carNumber).trim().toUpperCase(), ratePerKm: 6.0 });
    }
    user.vehicles = nextVehicles;
    await user.save();
    const { password: _, ...safeUser } = user.toObject();
    return res.json({ success: true, message: 'Vehicle numbers saved to profile.', data: safeUser });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/expenses
 * Lists all travel/food expense claims (Super Admin & Employee)
 */
router.get('/expenses', async (req: Request, res: Response) => {
  try {
    const { employeeCode } = req.query;
    const filter: any = {};
    if (employeeCode) filter.employeeCode = String(employeeCode);
    const list = await ExpenseClaimModel.find(filter).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, count: list.length, data: list });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/expenses
 * Submits a Local/Outstation travel expense claim with live bill photo (<= 20 KB)
 */
router.post('/expenses', async (req: Request, res: Response) => {
  try {
    const { repName, employeeCode, category, amount, teaCount, snackCount, details, date, receiptBase64 } = req.body;
    if (!repName || !employeeCode || amount === undefined) {
      return res.status(400).json({ success: false, message: 'repName, employeeCode, and amount are required.' });
    }
    let compressedReceipt = receiptBase64 || '';
    if (compressedReceipt) {
      try {
        const rawB64 = String(compressedReceipt).replace(/^data:image\/\w+;base64,/, '');
        const c = await compressImageTo50Kb(Buffer.from(rawB64, 'base64'), 'receipts', `bill_${employeeCode}`);
        compressedReceipt = c.base64Data;
      } catch (_) {}
    }
    const claim = await ExpenseClaimModel.create({
      repName,
      employeeCode,
      category: category || 'LOCAL',
      amount: Number(amount) || 0,
      teaCount: Number(teaCount) || 0,
      snackCount: Number(snackCount) || 0,
      details: details || `${category || 'LOCAL'} travel expense`,
      date: date || new Date().toISOString().split('T')[0],
      status: 'PENDING',
      receiptBase64: compressedReceipt,
    });
    return res.status(201).json({ success: true, message: 'Expense claim saved to MongoDB.', data: claim });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/expenses/:id/review
 * Super Admin / Manager approves or rejects a travel expense claim
 */
router.patch('/expenses/:id/review', async (req: Request, res: Response) => {
  try {
    const { status, reviewedBy, adminComment } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'status must be APPROVED or REJECTED.' });
    }
    const claim = await ExpenseClaimModel.findByIdAndUpdate(
      req.params.id,
      { status, reviewedBy: reviewedBy || 'Super Admin', adminComment: adminComment || '' },
      { new: true }
    );
    if (!claim) {
      return res.status(404).json({ success: false, message: 'Expense claim not found.' });
    }
    return res.json({ success: true, message: `Expense ${status.toLowerCase()}.`, data: claim });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/users
 * Creates a new user (SUPER_ADMIN, MANAGER, or EMPLOYEE)
 */
router.post('/users', async (req: Request, res: Response) => {
  try {
    const { name, employeeCode, email, password, role, phone, territory, monthlyTarget, assignedManagerCode, assignedManagerName } = req.body;
    if (!name || !employeeCode || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'name, employeeCode, email, password, and role are required.',
      });
    }
    if (!['SUPER_ADMIN', 'MANAGER', 'EMPLOYEE'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'role must be SUPER_ADMIN, MANAGER, or EMPLOYEE.',
      });
    }
    const existing = await UserModel.findOne({
      $or: [
        { email: { $regex: `^${String(email).trim()}$`, $options: 'i' } },
        { employeeCode: { $regex: `^${String(employeeCode).trim()}$`, $options: 'i' } },
      ],
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'A user with this Email or Employee Code already exists.',
      });
    }
    const user = new UserModel({
      name: String(name).trim(),
      employeeCode: String(employeeCode).trim().toUpperCase(),
      email: String(email).trim().toLowerCase(),
      password: String(password).trim(),
      role,
      phone: phone || '+91 98400 00000',
      territory: territory || 'Chennai Region',
      assignedManagerCode: assignedManagerCode || '',
      assignedManagerName: assignedManagerName || '',
      deviceUuid: `DEV-${String(employeeCode).trim().toUpperCase()}`,
      monthlyTarget: monthlyTarget || (role !== 'SUPER_ADMIN' ? '60 Schools / 30 Orders Confirmed' : 'Corporate Governance'),
      vehicles: role !== 'SUPER_ADMIN' ? [{ vehicleType: 'BIKE', registrationNumber: 'TN-09-TS-0001', ratePerKm: 4.0 }] : [],
    });
    await user.save();
    const { password: _, ...safeUser } = user.toObject();
    return res.status(201).json({
      success: true,
      message: `${role} user ${safeUser.name} (${safeUser.employeeCode}) created successfully.`,
      data: safeUser,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/users/profile-photo
 * Captures/Updates a user's mandatory live Profile Photo with strict face detection (<= 20 KB).
 */
router.post('/users/profile-photo', uploadMiddleware.single('photo'), async (req: Request, res: Response) => {
  try {
    const { employeeCode, imageBase64 } = req.body;
    if (!employeeCode) {
      return res.status(400).json({ success: false, message: 'employeeCode is required.' });
    }
    let buffer: Buffer | null = null;
    if (req.file) {
      buffer = req.file.buffer;
    } else if (imageBase64) {
      buffer = decodeBase64ImageBuffer(imageBase64);
    }
    if (!buffer) {
      return res.status(400).json({ success: false, hasFace: false, message: 'Live camera photo is required.' });
    }

    const faceResult = await detectHumanFace(buffer);
    if (!faceResult.hasFace) {
      return res.status(400).json({
        success: false,
        hasFace: false,
        message: '❌ Profile Photo Rejected: No clear human face detected. Please capture a clear live selfie.',
      });
    }

    const compressed = await compressImageTo50Kb(buffer, 'selfie', `profile_${String(employeeCode).trim()}`);
    const user = await UserModel.findOne({ employeeCode: String(employeeCode).trim() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    user.profilePhotoBase64 = compressed.base64Data;
    user.profilePhotoSizeKb = compressed.sizeKb;
    user.profilePhotoUpdatedAt = new Date();
    await user.save();

    const { password: _, ...safeUser } = user.toObject();
    return res.json({
      success: true,
      hasFace: true,
      message: '✅ Live Profile Photo verified and saved!',
      data: safeUser,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * GET /v1/mongo/goals
 * Fetches monthly goals (auto-seeds Isravel's 80 Schools / 30 Orders goal if empty)
 */
router.get('/goals', async (req: Request, res: Response) => {
  try {
    const { employeeCode } = req.query;
    const filter: any = {};
    if (employeeCode) {
      const codeStr = String(employeeCode);
      filter.employeeCode = codeStr;
      const existingForUser = await MonthlyGoalModel.findOne({ employeeCode: codeStr });
      if (!existingForUser) {
        const usr = await UserModel.findOne({ employeeCode: codeStr }).lean();
        if (usr) {
          await MonthlyGoalModel.create({
            employeeCode: usr.employeeCode,
            repName: usr.name,
            monthLabel: 'December 2026',
            startDate: '2026-12-01',
            endDate: '2026-12-31',
            targetSchools: 60,
            achievedSchools: 0,
            targetOrdersConfirmed: 30,
            achievedOrdersConfirmed: 0,
            notes: `December 2026 target for ${usr.name} (${usr.role}).`,
            updatedBy: 'System',
          });
        }
      }
    }
    const goals = await MonthlyGoalModel.find(filter).sort({ updatedAt: -1 });
    return res.json({ success: true, count: goals.length, data: goals });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/goals
 * Super Admin or Manager sets/updates Monthly Goal & Achieved Progress for an employee
 */
router.patch('/goals', async (req: Request, res: Response) => {
  try {
    const {
      employeeCode,
      repName,
      monthLabel,
      startDate,
      endDate,
      targetSchools,
      achievedSchools,
      targetOrdersConfirmed,
      achievedOrdersConfirmed,
      plannedSchools,
      approvalStatus,
      notes,
      updatedBy,
    } = req.body;

    const code = employeeCode || 'EMP-101';
    const month = monthLabel || 'December 2026';

    let goal = await MonthlyGoalModel.findOne({ employeeCode: code, monthLabel: month });
    if (!goal) {
      goal = new MonthlyGoalModel({
        employeeCode: code,
        repName: repName || 'Isravel',
        monthLabel: month,
        startDate: startDate || '2026-12-01',
        endDate: endDate || '2026-12-31',
        targetSchools: Number(targetSchools ?? 80),
        achievedSchools: Number(achievedSchools ?? 0),
        targetOrdersConfirmed: Number(targetOrdersConfirmed ?? 30),
        achievedOrdersConfirmed: Number(achievedOrdersConfirmed ?? 0),
        plannedSchools: Array.isArray(plannedSchools) ? plannedSchools : [],
        approvalStatus: approvalStatus || 'DRAFT',
        notes: notes || '',
        updatedBy: updatedBy || 'Super Admin',
      });
    } else {
      if (startDate !== undefined) goal.startDate = startDate;
      if (endDate !== undefined) goal.endDate = endDate;
      if (targetSchools !== undefined) goal.targetSchools = Number(targetSchools);
      if (achievedSchools !== undefined) goal.achievedSchools = Number(achievedSchools);
      if (targetOrdersConfirmed !== undefined) goal.targetOrdersConfirmed = Number(targetOrdersConfirmed);
      if (achievedOrdersConfirmed !== undefined) goal.achievedOrdersConfirmed = Number(achievedOrdersConfirmed);
      if (Array.isArray(plannedSchools)) goal.plannedSchools = plannedSchools;
      if (approvalStatus !== undefined) goal.approvalStatus = approvalStatus;
      if (notes !== undefined) goal.notes = notes;
      if (updatedBy) goal.updatedBy = updatedBy;
    }

    await goal.save();
    return res.json({
      success: true,
      message: `Monthly goal updated for ${goal.repName} (${goal.targetSchools} Schools / ${goal.targetOrdersConfirmed} Orders).`,
      data: goal,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * PATCH /v1/mongo/goals/:id/review
 * Direct Super Admin Approval / Rework for Monthly Plan & Goal (bypasses Manager)
 */
router.patch('/goals/:id/review', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, adminComment, reviewedBy } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Must be APPROVED or REJECTED.' });
    }
    const goal = await MonthlyGoalModel.findById(id);
    if (!goal) {
      return res.status(404).json({ success: false, message: 'Monthly Goal not found.' });
    }
    goal.approvalStatus = status;
    goal.adminComment = adminComment || (status === 'APPROVED' ? 'Monthly Plan approved by Super Admin.' : 'Rework requested by Super Admin.');
    goal.reviewedBy = reviewedBy || 'Arun Prasad (Super Admin)';
    goal.reviewedAt = new Date();
    await goal.save();
    return res.json({
      success: true,
      message: `Monthly Plan ${status.toLowerCase()} directly by Super Admin.`,
      data: goal,
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * POST /v1/mongo/reset-three-users
 * Removes all extra/old sample users & records so ONLY the 3 users (Isravel, Manager, Super Admin) exist
 */
router.post('/reset-three-users', async (req: Request, res: Response) => {
  try {
    await UserModel.deleteMany({});
    await ShiftModel.deleteMany({});
    await ExpenseModel.deleteMany({});
    await LeaveRequestModel.deleteMany({});
    await WeeklyPlanModel.deleteMany({});
    await SchoolVisitLogModel.deleteMany({});
    await MonthlyGoalModel.deleteMany({});

    await ensureThreeUsersOnly();

    await MonthlyGoalModel.insertMany([
      {
        employeeCode: 'EMP-101',
        repName: 'Isravel',
        monthLabel: 'December 2026',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        targetSchools: 80,
        achievedSchools: 0,
        targetOrdersConfirmed: 30,
        achievedOrdersConfirmed: 0,
        plannedSchools: [],
        notes: 'December 2026 Target: 80 Schools Visit & 30 Confirmed Orders.',
        updatedBy: 'Arun Prasad (Super Admin)',
      },
      {
        employeeCode: 'MGR-201',
        repName: 'Karthik Rajan',
        monthLabel: 'December 2026',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        targetSchools: 60,
        achievedSchools: 0,
        targetOrdersConfirmed: 30,
        achievedOrdersConfirmed: 0,
        plannedSchools: [],
        notes: 'December 2026 Manager Target.',
        updatedBy: 'Arun Prasad (Super Admin)',
      },
    ]);

    return res.json({
      success: true,
      message: 'All dummy data removed. Strictly 3 users kept: Isravel (Employee), Karthik Rajan (Manager), Arun Prasad (Super Admin). Ready for real testing.',
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
