import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from root or local
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),
  host: process.env.HOST || '0.0.0.0',
  jwt: {
    secret: process.env.JWT_SECRET || 'techno_sales_default_jwt_secret_2026',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'techno_sales_default_refresh_secret_2026',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },
  db: {
    url: process.env.DATABASE_URL || 'postgres://techno_user:SecurePass2026!@localhost:5432/techno_sales',
  },
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/techno_sales',
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  storage: {
    uploadDir: path.resolve(process.env.UPLOAD_STORAGE_PATH || '../data/uploads'),
    maxPhotoSizeMb: parseInt(process.env.MAX_PHOTO_SIZE_MB || '25', 10),
  },
  antiMalpractice: {
    stationaryMinutes: parseInt(process.env.STATIONARY_DWELL_THRESHOLD_MINUTES || '120', 10),
    stationaryRadiusMeters: parseInt(process.env.STATIONARY_RADIUS_METERS || '50', 10),
    maxKmTolerancePercent: parseFloat(process.env.MAX_KM_DISCREPANCY_TOLERANCE_PERCENT || '25'),
    mockGpsBlocking: process.env.MOCK_GPS_BLOCKING_ENABLED !== 'false',
  },
  reimbursement: {
    bikeRate: parseFloat(process.env.BIKE_PER_KM_RATE || '3.50'),
    carRate: parseFloat(process.env.CAR_PER_KM_RATE || '8.00'),
  }
};
