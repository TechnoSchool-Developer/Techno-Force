import mongoose from 'mongoose';
import dns from 'dns';
import { config } from '../config/env';

// Configure reliable DNS servers for Node.js to resolve MongoDB Atlas SRV records on Windows
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch (e) {
  // Ignore if restricted
}

/**
 * Connect to MongoDB for Testing & Work storage.
 * Works with both local MongoDB Community Server and free cloud MongoDB Atlas.
 */
export async function connectMongoDB(): Promise<boolean> {
  const mongoUri = process.env.MONGODB_URI || config.mongodb?.uri || 'mongodb://127.0.0.1:27017/techno_sales';

  try {
    console.log(`[MongoDB] Connecting to MongoDB Atlas cluster...`);
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 6000,
    } as any);
    console.log('✅ [MongoDB] Connected successfully to Live MongoDB Database!');
    return true;
  } catch (error: any) {
    console.warn(`⚠️ [MongoDB] Could not connect to MongoDB: ${error.message}`);
    console.warn('ℹ️ [MongoDB] If using MongoDB Atlas, check your connection string in .env (MONGODB_URI).');
    return false;
  }
}

// =============================================================================
// 1. ATTENDANCE & SHIFT SCHEMA
// =============================================================================
export interface IShift {
  userId?: string;
  repName: string;
  employeeCode: string;
  shiftDate?: Date;
  vehicle: string;
  checkInTime: Date;
  checkOutTime?: Date;
  startKm: number;
  endKm?: number;
  traveledKm?: number;
  gpsDistanceKm?: number;
  discrepancyPercent?: number;
  allowance?: number;
  startPhotoUrl?: string;
  startPhotoSizeKb?: number;
  startPhotoBase64?: string;
  startOdometerPhotoBase64?: string;
  endPhotoUrl?: string;
  endPhotoSizeKb?: number;
  endPhotoBase64?: string;
  endOdometerPhotoBase64?: string;
  checkInFaceVerified?: boolean;
  checkOutFaceVerified?: boolean;
  checkInLocation?: {
    latitude: number;
    longitude: number;
    address?: string;
    distanceFromBaseMeters?: number;
    isWithin1Km?: boolean;
  };
  checkOutLocation?: {
    latitude: number;
    longitude: number;
    address?: string;
  };
  liveLocation?: {
    latitude: number;
    longitude: number;
    speed?: string;
    updatedAt?: Date;
  };
  allocatedLocation?: {
    name: string;
    latitude: number;
    longitude: number;
    distanceMeters: number;
    isWithin500m: boolean;
  };
  dutyTimer?: string;
  status: 'ACTIVE' | 'APPROVED' | 'FLAGGED_STATIONARY' | 'FLAGGED_MISMATCH' | 'REJECTED_MOCK_GPS';
  deviceUuid?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const ShiftSchema = new mongoose.Schema<IShift>(
  {
    userId: { type: String, index: true },
    repName: { type: String, required: true },
    employeeCode: { type: String, required: true, index: true },
    shiftDate: { type: Date, default: Date.now, index: true },
    vehicle: { type: String, default: 'BIKE' },
    checkInTime: { type: Date, default: Date.now },
    checkOutTime: { type: Date },
    startKm: { type: Number, required: true },
    endKm: { type: Number },
    traveledKm: { type: Number, default: 0 },
    gpsDistanceKm: { type: Number, default: 0 },
    discrepancyPercent: { type: Number, default: 0 },
    allowance: { type: Number, default: 0 },
    startPhotoUrl: { type: String },
    startPhotoSizeKb: { type: Number, default: 48.0 },
    startPhotoBase64: { type: String },
    startOdometerPhotoBase64: { type: String },
    endPhotoUrl: { type: String },
    endPhotoSizeKb: { type: Number, default: 48.0 },
    endPhotoBase64: { type: String },
    endOdometerPhotoBase64: { type: String },
    checkInFaceVerified: { type: Boolean, default: true },
    checkOutFaceVerified: { type: Boolean, default: true },
    checkInLocation: {
      latitude: { type: Number },
      longitude: { type: Number },
      address: { type: String },
      distanceFromBaseMeters: { type: Number },
      isWithin1Km: { type: Boolean, default: true },
    },
    checkOutLocation: {
      latitude: { type: Number },
      longitude: { type: Number },
      address: { type: String },
    },
    liveLocation: {
      latitude: { type: Number },
      longitude: { type: Number },
      speed: { type: String },
      updatedAt: { type: Date },
    },
    allocatedLocation: {
      name: { type: String, default: 'Velammal Matriculation Higher Sec School (Mogappair)' },
      latitude: { type: Number, default: 13.0886 },
      longitude: { type: Number, default: 80.1748 },
      distanceMeters: { type: Number, default: 120 },
      isWithin500m: { type: Boolean, default: true },
    },
    dutyTimer: { type: String, default: '00:00:00' },
    status: {
      type: String,
      enum: ['ACTIVE', 'APPROVED', 'FLAGGED_STATIONARY', 'FLAGGED_MISMATCH', 'REJECTED_MOCK_GPS'],
      default: 'ACTIVE',
    },
    deviceUuid: { type: String },
  },
  { timestamps: true }
);

export const ShiftModel = mongoose.models.Shift || mongoose.model<IShift>('Shift', ShiftSchema);

// =============================================================================
// 2. EXPENSE CLAIM SCHEMA
// =============================================================================
export interface IExpense {
  userId?: string;
  repName: string;
  employeeCode: string;
  category: 'FUEL_ALLOWANCE' | 'PARKING' | 'TOLL' | 'CLIENT_FOOD' | 'OTHER';
  amount: number;
  notes?: string;
  receiptUrl?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  date?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const ExpenseSchema = new mongoose.Schema<IExpense>(
  {
    userId: { type: String, index: true },
    repName: { type: String, required: true },
    employeeCode: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: ['FUEL_ALLOWANCE', 'PARKING', 'TOLL', 'CLIENT_FOOD', 'OTHER'],
      required: true,
    },
    amount: { type: Number, required: true },
    notes: { type: String },
    receiptUrl: { type: String },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const ExpenseModel = mongoose.models.Expense || mongoose.model<IExpense>('Expense', ExpenseSchema);

// =============================================================================
// 3. SALES REPRESENTATIVE / USER SCHEMA
// =============================================================================
export interface IUser {
  name: string;
  employeeCode: string;
  phone: string;
  email?: string;
  password?: string;
  role: string;
  territory: string;
  assignedManagerCode?: string;
  assignedManagerName?: string;
  deviceUuid: string;
  monthlyTarget: string;
  profilePhotoBase64?: string;
  profilePhotoSizeKb?: number;
  profilePhotoUpdatedAt?: Date;
  vehicles: Array<{
    vehicleType: string;
    registrationNumber: string;
    ratePerKm: number;
  }>;
}

const UserSchema = new mongoose.Schema<IUser>(
  {
    name: { type: String, required: true },
    employeeCode: { type: String, required: true, unique: true },
    phone: { type: String, required: true },
    email: { type: String },
    password: { type: String },
    role: { type: String, default: 'EMPLOYEE' },
    territory: { type: String, default: 'North Chennai' },
    assignedManagerCode: { type: String, default: '' },
    assignedManagerName: { type: String, default: '' },
    deviceUuid: { type: String, required: true },
    monthlyTarget: { type: String, default: '80 Schools / 30 Orders Confirmed' },
    profilePhotoBase64: { type: String },
    profilePhotoSizeKb: { type: Number },
    profilePhotoUpdatedAt: { type: Date },
    vehicles: [
      {
        vehicleType: { type: String },
        registrationNumber: { type: String },
        ratePerKm: { type: Number },
      },
    ],
  },
  { timestamps: true }
);

export const UserModel: mongoose.Model<IUser> =
  (mongoose.models.User as mongoose.Model<IUser>) || mongoose.model<IUser>('User', UserSchema);

// =============================================================================
// 3B. MONTHLY GOAL / TARGET SCHEMA & MODEL
// =============================================================================
export interface IMonthlyPlannedSchool {
  schoolId?: string;
  schoolName: string;
  pincode: string;
  campus?: string;
  address?: string;
  visitStatus?: string;
  source?: string;
}

export interface IMonthlyGoal {
  employeeCode: string;
  repName: string;
  monthLabel: string; // 'December 2026'
  startDate?: string; // '2026-12-01'
  endDate?: string;   // '2026-12-31'
  targetSchools: number; // e.g. 60 or 80
  achievedSchools: number;
  targetOrdersConfirmed: number; // e.g. 30
  achievedOrdersConfirmed: number;
  plannedSchools?: IMonthlyPlannedSchool[];
  approvalStatus?: 'DRAFT' | 'PENDING_SUPER_ADMIN_APPROVAL' | 'APPROVED' | 'REJECTED';
  adminComment?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  notes?: string;
  updatedBy?: string;
}

const MonthlyGoalSchema = new mongoose.Schema<IMonthlyGoal>(
  {
    employeeCode: { type: String, required: true },
    repName: { type: String, required: true },
    monthLabel: { type: String, required: true, default: 'December 2026' },
    startDate: { type: String, default: '2026-12-01' },
    endDate: { type: String, default: '2026-12-31' },
    targetSchools: { type: Number, required: true, default: 80 },
    achievedSchools: { type: Number, required: true, default: 0 },
    targetOrdersConfirmed: { type: Number, required: true, default: 30 },
    achievedOrdersConfirmed: { type: Number, required: true, default: 0 },
    plannedSchools: {
      type: [
        {
          schoolId: { type: String },
          schoolName: { type: String, required: true },
          pincode: { type: String, required: true },
          campus: { type: String, default: 'Main Campus' },
          address: { type: String, default: '' },
          visitStatus: { type: String, default: 'PLANNED' },
          source: { type: String, default: 'PINCODE_FETCH' },
        },
      ],
      default: [],
    },
    approvalStatus: {
      type: String,
      enum: ['DRAFT', 'PENDING_SUPER_ADMIN_APPROVAL', 'APPROVED', 'REJECTED'],
      default: 'DRAFT',
    },
    adminComment: { type: String, default: '' },
    reviewedBy: { type: String, default: '' },
    reviewedAt: { type: Date },
    notes: { type: String, default: '' },
    updatedBy: { type: String, default: 'Super Admin' },
  },
  { timestamps: true }
);

export const MonthlyGoalModel: mongoose.Model<IMonthlyGoal> =
  (mongoose.models.MonthlyGoal as mongoose.Model<IMonthlyGoal>) ||
  mongoose.model<IMonthlyGoal>('MonthlyGoal', MonthlyGoalSchema);

// =============================================================================
// 4. LEAVE REQUEST SCHEMA & MODEL
// =============================================================================
export interface ILeaveRequest {
  repName: string;
  employeeCode: string;
  territory: string;
  leaveType: string; // 'CASUAL' | 'SICK' | 'PERSONAL' | 'EMERGENCY'
  fromDate: string;
  toDate: string;
  daysCount: number;
  reason: string;
  status: 'PENDING' | 'PENDING_MANAGER_APPROVAL' | 'MANAGER_REJECTED' | 'PENDING_SUPER_ADMIN_APPROVAL' | 'APPROVED' | 'REJECTED';
  managerComment?: string;
  managerReviewedBy?: string;
  managerReviewedAt?: Date;
  adminComment?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const LeaveRequestSchema = new mongoose.Schema<ILeaveRequest>(
  {
    repName: { type: String, required: true },
    employeeCode: { type: String, required: true },
    territory: { type: String, default: 'Chennai Central' },
    leaveType: { type: String, required: true, default: 'CASUAL' },
    fromDate: { type: String, required: true },
    toDate: { type: String, required: true },
    daysCount: { type: Number, default: 1 },
    reason: { type: String, required: true },
    status: { type: String, required: true, default: 'PENDING_MANAGER_APPROVAL' },
    managerComment: { type: String, default: '' },
    managerReviewedBy: { type: String, default: '' },
    managerReviewedAt: { type: Date },
    adminComment: { type: String, default: '' },
    reviewedBy: { type: String },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

export const LeaveRequestModel: mongoose.Model<ILeaveRequest> =
  (mongoose.models.LeaveRequest as mongoose.Model<ILeaveRequest>) ||
  mongoose.model<ILeaveRequest>('LeaveRequest', LeaveRequestSchema);

// =============================================================================
// 5. WEEKLY SCHOOL VISIT PLAN SCHEMA & MODEL
// =============================================================================
export interface IPlannedSchool {
  id: string;
  name: string;
  campus: string;
  pincode?: string;
  area?: string;
  latitude?: number;
  longitude?: number;
  timeWindow: string;
  purpose: string;
  priority?: 'NORMAL' | 'HIGH' | 'CRITICAL' | 'DUTY_BASE';
}

export interface IPlannedDay {
  day: string; // 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday'
  date: string; // '07 Dec 2026'
  schools: IPlannedSchool[];
}

export interface IReviewHistoryEntry {
  action:
    | 'SUBMITTED'
    | 'MANAGER_REJECTED'
    | 'MANAGER_APPROVED'
    | 'SUPER_ADMIN_REJECTED'
    | 'RESUBMITTED'
    | 'APPROVED'
    | 'REJECTED';
  comment: string;
  by: string;
  revision: number;
  timestamp: Date;
}

export type WeeklyPlanStatus =
  | 'DRAFT'
  | 'PENDING_MANAGER_APPROVAL'
  | 'MANAGER_REJECTED'
  | 'PENDING_SUPER_ADMIN_APPROVAL'
  | 'SUPER_ADMIN_REJECTED'
  | 'APPROVED'
  | 'PENDING_APPROVAL'
  | 'REJECTED';

export interface IWeeklyPlan {
  repName: string;
  employeeCode: string;
  territory: string;
  weekLabel: string;
  weekStartDate: string;
  plannedDays: IPlannedDay[];
  status: WeeklyPlanStatus;
  revisionCount: number;
  managerComment?: string;
  managerReviewedBy?: string;
  managerReviewedAt?: Date;
  adminComment?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  addedToActivePlan: boolean;
  reviewHistory: IReviewHistoryEntry[];
  createdAt?: Date;
  updatedAt?: Date;
}

const PlannedSchoolSchema = new mongoose.Schema<IPlannedSchool>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    campus: { type: String, required: true },
    pincode: { type: String, default: '' },
    area: { type: String, default: '' },
    latitude: { type: Number },
    longitude: { type: Number },
    timeWindow: { type: String, default: '10:00 AM - 12:00 PM' },
    purpose: { type: String, required: true },
    priority: { type: String, default: 'NORMAL' },
  },
  { _id: false }
);

const PlannedDaySchema = new mongoose.Schema<IPlannedDay>(
  {
    day: { type: String, required: true },
    date: { type: String, required: true },
    schools: { type: [PlannedSchoolSchema], default: [] },
  },
  { _id: false }
);

const ReviewHistorySchema = new mongoose.Schema<IReviewHistoryEntry>(
  {
    action: { type: String, required: true },
    comment: { type: String, default: '' },
    by: { type: String, required: true },
    revision: { type: Number, default: 1 },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const WeeklyPlanSchema = new mongoose.Schema<IWeeklyPlan>(
  {
    repName: { type: String, required: true },
    employeeCode: { type: String, required: true },
    territory: { type: String, default: 'Chennai Central' },
    weekLabel: { type: String, required: true },
    weekStartDate: { type: String, required: true },
    plannedDays: { type: [PlannedDaySchema], default: [] },
    status: { type: String, required: true, default: 'PENDING_MANAGER_APPROVAL' },
    revisionCount: { type: Number, default: 1 },
    managerComment: { type: String, default: '' },
    managerReviewedBy: { type: String },
    managerReviewedAt: { type: Date },
    adminComment: { type: String, default: '' },
    reviewedBy: { type: String },
    reviewedAt: { type: Date },
    addedToActivePlan: { type: Boolean, default: false },
    reviewHistory: { type: [ReviewHistorySchema], default: [] },
  },
  { timestamps: true }
);

export const WeeklyPlanModel: mongoose.Model<IWeeklyPlan> =
  (mongoose.models.WeeklyPlan as mongoose.Model<IWeeklyPlan>) ||
  mongoose.model<IWeeklyPlan>('WeeklyPlan', WeeklyPlanSchema);

// =============================================================================
// 6. SCHOOL DIRECTORY & MULTI-VISIT LOG SCHEMA & MODELS
// =============================================================================
export interface ISchool {
  name: string;
  campus: string;
  pincode: string;
  nearbyPincodes: string[];
  area: string;
  address: string;
  contactPerson: string;
  phone: string;
  category?: string;
}

const SchoolSchema = new mongoose.Schema<ISchool>(
  {
    name: { type: String, required: true },
    campus: { type: String, required: true },
    pincode: { type: String, required: true },
    nearbyPincodes: { type: [String], default: [] },
    area: { type: String, required: true },
    address: { type: String, required: true },
    contactPerson: { type: String, default: 'Principal' },
    phone: { type: String, default: '+91 98400 00000' },
    category: { type: String, default: 'PARTNER_SCHOOL' },
  },
  { timestamps: true }
);

export const SchoolModel: mongoose.Model<ISchool> =
  (mongoose.models.School as mongoose.Model<ISchool>) ||
  mongoose.model<ISchool>('School', SchoolSchema);

export interface ISchoolVisitLog {
  schoolId?: string;
  schoolName: string;
  pincode: string;
  campus: string;
  repName: string;
  employeeCode: string;
  visitDate: string; // '2026-12-12'
  visitTime: string; // '10:15 AM'
  whatWasDone: string;
  outcomeTag: string; // 'STEM_DEMO' | 'KIT_DELIVERY' | 'FEE_COLLECTION' | 'RENEWAL_MEETING' | 'ORDER_CONFIRMED' | 'CHECK_IN'
  geofenceStatus: string;
  followUpDate?: string; // '2026-12-18'
  contactPerson?: string;
  contactPhone?: string;
  orderStatus?: string;
  otherDetails?: string;
  schoolCheckInTime?: string;
  schoolCheckInPhotoBase64?: string;
  schoolCheckOutTime?: string;
  schoolCheckOutPhotoBase64?: string;
  visitStage?: 'PENDING' | 'CHECKED_IN' | 'COMPLETED';
  isAutoCheckout?: boolean;
  recheckInStatus?: 'NONE' | 'PENDING_MANAGER_APPROVAL' | 'APPROVED' | 'REJECTED';
  recheckInReason?: string;
  recheckInRequestedAt?: string;
  recheckInReviewedBy?: string;
  recheckInManagerComment?: string;
}

const SchoolVisitLogSchema = new mongoose.Schema<ISchoolVisitLog>(
  {
    schoolId: { type: String },
    schoolName: { type: String, required: true },
    pincode: { type: String, required: true },
    campus: { type: String, required: true },
    repName: { type: String, required: true },
    employeeCode: { type: String, required: true },
    visitDate: { type: String, required: true },
    visitTime: { type: String, required: true },
    whatWasDone: { type: String, required: true },
    outcomeTag: { type: String, default: 'CHECK_IN' },
    geofenceStatus: { type: String, default: 'Within 200m (Verified)' },
    followUpDate: { type: String, default: '' },
    contactPerson: { type: String, default: '' },
    contactPhone: { type: String, default: '' },
    orderStatus: { type: String, default: '' },
    otherDetails: { type: String, default: '' },
    schoolCheckInTime: { type: String, default: '' },
    schoolCheckInPhotoBase64: { type: String, default: '' },
    schoolCheckOutTime: { type: String, default: '' },
    schoolCheckOutPhotoBase64: { type: String, default: '' },
    visitStage: { type: String, enum: ['PENDING', 'CHECKED_IN', 'COMPLETED'], default: 'COMPLETED' },
    isAutoCheckout: { type: Boolean, default: false },
    recheckInStatus: { type: String, enum: ['NONE', 'PENDING_MANAGER_APPROVAL', 'APPROVED', 'REJECTED'], default: 'NONE' },
    recheckInReason: { type: String, default: '' },
    recheckInRequestedAt: { type: String, default: '' },
    recheckInReviewedBy: { type: String, default: '' },
    recheckInManagerComment: { type: String, default: '' },
  },
  { timestamps: true }
);

export const SchoolVisitLogModel: mongoose.Model<ISchoolVisitLog> =
  (mongoose.models.SchoolVisitLog as mongoose.Model<ISchoolVisitLog>) ||
  mongoose.model<ISchoolVisitLog>('SchoolVisitLog', SchoolVisitLogSchema);

// =============================================================================
// 7. TRAVEL EXPENSE CLAIM SCHEMA & MODEL (LOCAL / OUTSTATION + LIVE BILL PHOTO)
// =============================================================================
export interface IExpenseClaim {
  repName: string;
  employeeCode: string;
  category: 'LOCAL' | 'OUTSTATION' | string;
  amount: number;
  teaCount?: number;
  snackCount?: number;
  details: string;
  date: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'FLAGGED';
  receiptBase64?: string;
  reviewedBy?: string;
  adminComment?: string;
}

const ExpenseClaimSchema = new mongoose.Schema<IExpenseClaim>(
  {
    repName: { type: String, required: true },
    employeeCode: { type: String, required: true },
    category: { type: String, default: 'LOCAL' },
    amount: { type: Number, required: true },
    teaCount: { type: Number, default: 0 },
    snackCount: { type: Number, default: 0 },
    details: { type: String, default: '' },
    date: { type: String, required: true },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'], default: 'PENDING' },
    receiptBase64: { type: String, default: '' },
    reviewedBy: { type: String, default: '' },
    adminComment: { type: String, default: '' },
  },
  { timestamps: true }
);

export const ExpenseClaimModel: mongoose.Model<IExpenseClaim> =
  (mongoose.models.ExpenseClaim as mongoose.Model<IExpenseClaim>) ||
  mongoose.model<IExpenseClaim>('ExpenseClaim', ExpenseClaimSchema);
