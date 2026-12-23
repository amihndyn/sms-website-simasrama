export type UserRole =
  | 'super_admin'
  | 'mudir'
  | 'pengurus'
  | 'ketua_kamar'
  | 'santri'
  | 'orang_tua';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  mudir: 'Kepala Asrama / Mudir',
  pengurus: 'Pengurus / Musyrif',
  ketua_kamar: 'Ketua Kamar',
  santri: 'Santri',
  orang_tua: 'Orang Tua / Wali',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  mudir: 'Mudir',
  pengurus: 'Pengurus',
  ketua_kamar: 'Ketua Kamar',
  santri: 'Santri',
  orang_tua: 'Wali Santri',
};

export type ModuleKey =
  | 'dashboard'
  | 'users'
  | 'students'
  | 'dorms'
  | 'attendance'
  | 'leaves'
  | 'activities'
  | 'cleaning'
  | 'discipline'
  | 'counseling'
  | 'facilities'
  | 'reports'
  | 'announcements'
  | 'audit'
  | 'settings';

export interface UserAccount {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword?: boolean;
  phone?: string;
  assignedDormId?: string;
  assignedRoomId?: string;
  linkedStudentIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
  lastLoginAt?: unknown;
}

export interface Student {
  id: string;
  nis: string;
  fullName: string;
  gender: 'putra' | 'putri';
  birthPlaceDate?: string;
  className: string;
  entryYear: number;
  parentName?: string;
  parentPhone?: string;
  emergencyContact?: string;
  dormId?: string;
  dormName?: string;
  roomId?: string;
  roomLabel?: string;
  bedId?: string;
  bedCode?: string;
  userId?: string;
  status: 'aktif' | 'izin' | 'sakit' | 'arsip';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Dormitory {
  id: string;
  code: string;
  name: string;
  gender: 'putra' | 'putri';
  mudirName?: string;
  capacity: number;
  description?: string;
  createdAt?: unknown;
}

export interface Building {
  id: string;
  dormId: string;
  code: string;
  name: string;
  floorsCount: number;
  createdAt?: unknown;
}

export interface Room {
  id: string;
  dormId: string;
  dormName?: string;
  buildingId: string;
  buildingName?: string;
  floorNumber: number;
  roomNumber: string;
  capacity: number;
  occupiedCount: number;
  leaderId?: string;
  leaderName?: string;
  wardenId?: string;
  wardenName?: string;
  createdAt?: unknown;
}

export interface Bed {
  id: string;
  roomId: string;
  dormId: string;
  bedCode: string;
  status: 'kosong' | 'terisi' | 'perawatan';
  studentId?: string;
  studentName?: string;
  updatedAt?: unknown;
}

export interface RoomAssignment {
  id: string;
  studentId: string;
  studentName: string;
  dormId?: string;
  roomId: string;
  roomLabel?: string;
  bedId: string;
  bedCode?: string;
  startDate: string;
  endDate?: string;
  status: 'aktif' | 'pindah' | 'selesai';
  reason?: string;
  createdBy?: string;
  createdAt?: unknown;
}

export type AttendanceStatus =
  | 'hadir'
  | 'tidak_hadir'
  | 'izin'
  | 'sakit'
  | 'terlambat'
  | 'belum_kembali';

export interface Attendance {
  id: string;
  studentId: string;
  studentName: string;
  dormId?: string;
  roomId?: string;
  date: string;
  sessionType: 'pagi' | 'malam' | 'kegiatan' | 'khusus';
  status: AttendanceStatus;
  notes?: string;
  recordedBy: string;
  recordedByName?: string;
  createdAt?: unknown;
}

export type LeaveType =
  | 'pulang'
  | 'keluarga'
  | 'kesehatan'
  | 'pendidikan'
  | 'kegiatan_luar'
  | 'khusus';

export type LeaveStatus =
  | 'draft'
  | 'menunggu'
  | 'disetujui'
  | 'ditolak'
  | 'sedang_keluar'
  | 'sudah_kembali'
  | 'terlambat_kembali'
  | 'dibatalkan';

export interface LeaveRequest {
  id: string;
  studentId: string;
  studentName: string;
  studentUserId?: string;
  dormId?: string;
  roomId?: string;
  leaveType: LeaveType;
  reason: string;
  destination: string;
  destinationAddress?: string;
  outDate: string;
  outTime?: string;
  returnDate: string;
  returnTime?: string;
  escortName?: string;
  escortPhone?: string;
  status: LeaveStatus;
  qrToken?: string;
  parentConfirmed?: boolean;
  approvedByName?: string;
  checkOutAt?: string;
  checkInAt?: string;
  reviewNotes?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivitySchedule {
  id: string;
  title: string;
  category:
    | 'pagi'
    | 'salat'
    | 'tilawah'
    | 'belajar'
    | 'kebersihan'
    | 'makan'
    | 'malam'
    | 'istirahat';
  dormId?: string;
  dormLabel?: string;
  dayPattern: string;
  startTime: string;
  endTime: string;
  location?: string;
  picName?: string;
  notes?: string;
  createdAt?: unknown;
}

export interface CleaningRecord {
  id: string;
  dormId?: string;
  roomId?: string;
  roomLabel: string;
  date: string;
  area: 'kamar' | 'kamar_mandi' | 'lingkungan' | 'koridor';
  status: 'selesai' | 'belum_selesai' | 'perlu_perbaikan';
  picName?: string;
  inspectorName?: string;
  notes?: string;
  recordedBy: string;
  createdAt?: unknown;
}

export interface IncidentRecord {
  id: string;
  studentId?: string;
  studentName: string;
  dormId?: string;
  roomId?: string;
  category:
    | 'keterlambatan'
    | 'ketidakhadiran'
    | 'tata_tertib'
    | 'konflik'
    | 'kerusakan'
    | 'khusus';
  date: string;
  location: string;
  chronology: string;
  initialAction?: string;
  followUp?: string;
  status: 'dilaporkan' | 'diproses' | 'pembinaan' | 'selesai';
  reporterId: string;
  reporterName?: string;
  createdAt?: unknown;
}

export interface CounselingRecord {
  id: string;
  studentId?: string;
  studentName: string;
  counselorId: string;
  counselorName?: string;
  date: string;
  topic: string;
  notes: string;
  recommendation?: string;
  createdAt?: unknown;
}

export interface FacilityAsset {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  dormId?: string;
  roomId?: string;
  location: string;
  quantity: number;
  condition: 'baik' | 'perlu_servis' | 'rusak';
  notes?: string;
  createdAt?: unknown;
}

export interface MaintenanceReport {
  id: string;
  assetName: string;
  roomId?: string;
  roomLabel: string;
  dormId?: string;
  description: string;
  priority: 'rendah' | 'sedang' | 'tinggi';
  status: 'baru' | 'dijadwalkan' | 'dikerjakan' | 'selesai';
  resolutionNotes?: string;
  reportedBy: string;
  reporterName?: string;
  createdAt?: unknown;
}

export interface InventoryTransaction {
  id: string;
  assetId: string;
  assetName: string;
  type: 'masuk' | 'keluar';
  quantity: number;
  date: string;
  notes?: string;
  recordedBy: string;
  recordedByName?: string;
  createdAt?: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  targetRole: string;
  dormId?: string;
  isPinned?: boolean;
  authorId: string;
  authorName: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'izin' | 'absensi' | 'pengumuman' | 'kerusakan' | 'sistem';
  isRead: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string;
  summary: string;
  createdAt?: unknown;
}

export interface SystemSetting {
  id: string;
  institutionName: string;
  academicYear: string;
  attendanceMorningCutoff?: string;
  attendanceNightCutoff?: string;
  leaveAutoNotifyParent?: boolean;
  officialContactPhone?: string;
  updatedAt?: unknown;
}

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  pulang: 'Pulang ke Rumah',
  keluarga: 'Keperluan Keluarga',
  kesehatan: 'Kesehatan',
  pendidikan: 'Pendidikan',
  kegiatan_luar: 'Kegiatan Luar',
  khusus: 'Keperluan Khusus',
};

export const LEAVE_STATUS_LABELS: Record<LeaveStatus, string> = {
  draft: 'Draft',
  menunggu: 'Menunggu Persetujuan',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
  sedang_keluar: 'Sedang Keluar',
  sudah_kembali: 'Sudah Kembali',
  terlambat_kembali: 'Terlambat Kembali',
  dibatalkan: 'Dibatalkan',
};

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  hadir: 'Hadir',
  tidak_hadir: 'Tidak Hadir',
  izin: 'Izin',
  sakit: 'Sakit',
  terlambat: 'Terlambat',
  belum_kembali: 'Belum Kembali',
};

export const INCIDENT_CATEGORY_LABELS: Record<IncidentRecord['category'], string> = {
  keterlambatan: 'Keterlambatan',
  ketidakhadiran: 'Ketidakhadiran',
  tata_tertib: 'Pelanggaran Tata Tertib',
  konflik: 'Konflik',
  kerusakan: 'Kerusakan Fasilitas',
  khusus: 'Kejadian Khusus',
};
