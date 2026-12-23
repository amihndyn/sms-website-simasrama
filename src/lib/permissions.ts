import type { ModuleKey, UserRole } from '../types/simas';

export interface NavItem {
  key: ModuleKey;
  label: string;
  section: string;
  roles: UserRole[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    section: 'Utama',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar', 'santri', 'orang_tua'],
  },
  {
    key: 'students',
    label: 'Data Santri',
    section: 'Master Data',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar', 'orang_tua'],
  },
  {
    key: 'dorms',
    label: 'Gedung & Kamar',
    section: 'Master Data',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar'],
  },
  {
    key: 'attendance',
    label: 'Absensi Santri',
    section: 'Operasional',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar', 'santri', 'orang_tua'],
  },
  {
    key: 'leaves',
    label: 'Perizinan Keluar',
    section: 'Operasional',
    roles: ['super_admin', 'mudir', 'pengurus', 'santri', 'orang_tua'],
  },
  {
    key: 'activities',
    label: 'Jadwal Kegiatan',
    section: 'Operasional',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar', 'santri', 'orang_tua'],
  },
  {
    key: 'cleaning',
    label: 'Kebersihan & Piket',
    section: 'Pembinaan',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar', 'santri'],
  },
  {
    key: 'discipline',
    label: 'Kedisiplinan',
    section: 'Pembinaan',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar'],
  },
  {
    key: 'counseling',
    label: 'Konseling',
    section: 'Pembinaan',
    roles: ['super_admin', 'mudir', 'pengurus'],
  },
  {
    key: 'facilities',
    label: 'Fasilitas & Aset',
    section: 'Sarana',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar', 'santri'],
  },
  {
    key: 'announcements',
    label: 'Pengumuman',
    section: 'Komunikasi',
    roles: ['super_admin', 'mudir', 'pengurus', 'ketua_kamar', 'santri', 'orang_tua'],
  },
  {
    key: 'reports',
    label: 'Laporan & Ekspor',
    section: 'Administrasi',
    roles: ['super_admin', 'mudir', 'pengurus'],
  },
  {
    key: 'users',
    label: 'Manajemen Akun',
    section: 'Administrasi',
    roles: ['super_admin', 'mudir'],
  },
  {
    key: 'audit',
    label: 'Log Audit',
    section: 'Administrasi',
    roles: ['super_admin', 'mudir'],
  },
  {
    key: 'settings',
    label: 'Pengaturan',
    section: 'Administrasi',
    roles: ['super_admin'],
  },
];

export function getNavForRole(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function isStaffRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'mudir' || role === 'pengurus';
}

export function isExecutiveRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'mudir';
}
