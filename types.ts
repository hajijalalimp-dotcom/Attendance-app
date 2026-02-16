
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface DutySession {
  start: string; // HH:mm format
  end: string;   // HH:mm format
}

export interface StaffMember {
  id: string;
  name: string;
  designation: string;
  session1: DutySession;
  session2: DutySession;
  profilePhotoUrl?: string; // The reference photo for AI comparison
  createdAt: string;
}

export type ExitRequestStatus = 'None' | 'Pending' | 'Approved' | 'Rejected';

export interface AttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  staffDesignation: string;
  timestamp: string;
  location: Coordinates;
  status: 'Verified' | 'Failed' | 'Pending';
  photoUrl: string;
  distanceFromOffice: number;
  verificationConfidence: number;
  isModified?: boolean;
  modifiedAt?: string;
  originalStatus?: string;
  exitTimestamp?: string; // Track when they left the geofence
  exitRequestReason?: string;
  exitRequestStatus?: ExitRequestStatus;
  exitRequestHandledBy?: string;
}

export interface VerificationResult {
  isMatch: boolean;
  confidence: number;
  reasoning: string;
}

export enum AppState {
  IDLE = 'IDLE',
  SELECTING_STAFF = 'SELECTING_STAFF',
  CHECKING_LOCATION = 'CHECKING_LOCATION',
  CAPTURING_PHOTO = 'CAPTURING_PHOTO',
  VERIFYING = 'VERIFYING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export type UserRole = 'MANAGER' | 'OWNER';

export interface MerchantConfig {
  webhookUrl: string;
  merchantPin: string; // This is the Manager PIN
  ownerPin: string;    // This is the Owner PIN
  isEnabled: boolean;
  alertContacts: string[]; // 4 contact numbers for exit alerts
}

export type ViewMode = 'STAFF' | 'DASHBOARD';
