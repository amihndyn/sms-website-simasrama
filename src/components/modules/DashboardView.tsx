import { useEffect, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Calendar, FileText, Megaphone } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../lib/firebase';
import { isExecutiveRole, isStaffRole } from '../../lib/permissions';
import {
  INCIDENT_CATEGORY_LABELS,
  LEAVE_STATUS_LABELS,
  ROLE_LABELS,
  type ActivitySchedule,
  type Announcement,
  type Attendance,
  type Building,
  type Dormitory,
  type IncidentRecord,
  type LeaveRequest,
  type MaintenanceReport,
  type ModuleKey,
  type Room,
  type Student,
  type UserAccount,
} from '../../types/simas';
import { EmptyState, MetricBlock, PageHeader, StatusLabel } from '../ui/Common';

const CHART_NAVY = '#243B64';
const CHART_GOLD = '#C6A66B';
const CHART_STEEL = '#5B76A0';
const CHART_CRIMSON = '#991B1B';
const CHART_SLATE = '#8C94A3';

export function DashboardView({ onNavigate }: { onNavigate: (key: ModuleKey) => void }) {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<Student[]>([]);
  const [dorms, setDorms] = useState<Dormitory[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [schedules, setSchedules] = useState<ActivitySchedule[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceReport[]>([]);

  const role = profile?.role || 'santri';

  useEffect(() => {
    if (!profile) return;
    const currentProfile = profile;
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const safeGet = async <T,>(q: ReturnType<typeof query>): Promise<T[]> => {
          try {
            const snap = await getDocs(q);
            return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
          } catch {
            return [];
          }
        };

        const [dList, bList, rList, schList, annList] = await Promise.all([
          safeGet<Dormitory>(query(collection(db, 'dormitories'), limit(50))),
          safeGet<Building>(query(collection(db, 'buildings'), limit(100))),
          safeGet<Room>(query(collection(db, 'rooms'), limit(150))),
          safeGet<ActivitySchedule>(query(collection(db, 'activity_schedules'), limit(50))),
          safeGet<Announcement>(
            query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(8))
          ),
        ]);

        if (!active) return;
        setDorms(dList);
        setBuildings(bList);
        setRooms(rList);
        setSchedules(schList);
        setAnnouncements(annList);

        if (isStaffRole(role)) {
          const [sList, uList, aList, lList, iList, mList] = await Promise.all([
            safeGet<Student>(query(collection(db, 'students'), limit(200))),
            safeGet<UserAccount>(query(collection(db, 'users'), limit(150))),
            safeGet<Attendance>(
              query(collection(db, 'attendances'), orderBy('date', 'desc'), limit(200))
            ),
            safeGet<LeaveRequest>(
              query(collection(db, 'leave_requests'), orderBy('createdAt', 'desc'), limit(150))
            ),
            safeGet<IncidentRecord>(
              query(collection(db, 'incident_records'), orderBy('createdAt', 'desc'), limit(20))
            ),
            safeGet<MaintenanceReport>(query(collection(db, 'maintenance_reports'), limit(50))),
          ]);
          if (!active) return;
          setStudents(sList);
          setUsers(uList);
          setAttendances(aList);
          setLeaves(lList);
          setIncidents(iList);
          setMaintenance(mList);
        } else if (role === 'ketua_kamar') {
          const roomFilter = currentProfile.assignedRoomId
            ? query(
                collection(db, 'students'),
                where('roomId', '==', currentProfile.assignedRoomId),
                limit(50)
              )
            : query(collection(db, 'students'), where('roomId', '==', '__none__'), limit(1));
          const [sList, mList] = await Promise.all([
            safeGet<Student>(roomFilter),
            safeGet<MaintenanceReport>(
              query(collection(db, 'maintenance_reports'), limit(30))
            ),
          ]);
          if (!active) return;
          setStudents(sList);
          setMaintenance(mList);
        } else if (role === 'santri') {
          const [lList, mList] = await Promise.all([
            safeGet<LeaveRequest>(
              query(
                collection(db, 'leave_requests'),
                where('createdBy', '==', currentProfile.uid),
                limit(30)
              )
            ),
            safeGet<MaintenanceReport>(
              query(
                collection(db, 'maintenance_reports'),
                where('reportedBy', '==', currentProfile.uid),
                limit(20)
              )
            ),
          ]);
          if (!active) return;
          setLeaves(lList);
          setMaintenance(mList);
        } else if (role === 'orang_tua') {
          const linkedIds = currentProfile.linkedStudentIds || [];
          const studentDocs: Student[] = [];
          const leaveDocs: LeaveRequest[] = [];
          if (linkedIds.length > 0) {
            for (const sid of linkedIds.slice(0, 5)) {
              const sMatches = await safeGet<Student>(
                query(collection(db, 'students'), where('__name__', '==', sid), limit(1))
              );
              studentDocs.push(...sMatches);
              const lMatches = await safeGet<LeaveRequest>(
                query(collection(db, 'leave_requests'), where('studentId', '==', sid), limit(20))
              );
              leaveDocs.push(...lMatches);
            }
          }
          if (!active) return;
          setStudents(studentDocs);
          setLeaves(leaveDocs);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [profile, role]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-16 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
          <div className="h-72 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  // SANTRI DASHBOARD
  if (role === 'santri') {
    return (
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-xl border border-[#DFE2E8] bg-[#243B64] min-h-[200px] flex items-end">
          <img
            src="/src/assets/images/dorm_campus_banner_1797992151136.jpg"
            alt="Gedung asrama pesantren"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1B2D4E]/95 via-[#243B64]/65 to-[#243B64]/20" />
          <div className="relative z-10 p-6 sm:p-8 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#C6A66B] mb-1">Portal Santri</p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                Assalamu&apos;alaikum, {profile?.fullName}
              </h1>
              <p className="text-sm text-[#F5F0E6]/90 mt-1">
                Pantau jadwal harian, status perizinan, piket kebersihan, dan pengumuman asrama.
              </p>
            </div>
            <button
              onClick={() => onNavigate('leaves')}
              className="px-4 py-2.5 rounded-lg bg-[#C6A66B] text-[#1B2D4E] text-sm font-medium hover:bg-[#B89557] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ajukan Izin
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricBlock
            label="Pengajuan Izin Aktif"
            value={leaves.filter((l) => ['menunggu', 'disetujui', 'sedang_keluar'].includes(l.status)).length}
            meta="Menunggu, disetujui, atau sedang keluar"
          />
          <MetricBlock
            label="Laporan Kerusakan Saya"
            value={maintenance.filter((m) => m.status !== 'selesai').length}
            meta="Dalam proses penanganan sarana"
            accent="gold"
          />
          <MetricBlock
            label="Agenda Harian Asrama"
            value={schedules.length}
            meta="Kegiatan terdaftar"
            accent="neutral"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-[#243B64]">
                Riwayat Perizinan Terbaru
              </h2>
              <button
                onClick={() => onNavigate('leaves')}
                className="text-xs font-medium text-[#243B64] hover:text-[#947439] inline-flex items-center gap-1 cursor-pointer"
              >
                Lihat semua <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {leaves.length === 0 ? (
              <p className="text-sm text-[#616773] py-6 text-center">
                Belum ada pengajuan izin tercatat.
              </p>
            ) : (
              <div className="divide-y divide-[#F2F3F5]">
                {leaves.slice(0, 5).map((l) => (
                  <div key={l.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#30343B] truncate">{l.destination}</p>
                      <p className="text-xs text-[#616773] tabular-nums">
                        {l.outDate} s.d. {l.returnDate}
                      </p>
                    </div>
                    <StatusLabel
                      label={LEAVE_STATUS_LABELS[l.status]}
                      tone={
                        l.status === 'ditolak' || l.status === 'terlambat_kembali'
                          ? 'crimson'
                          : l.status === 'menunggu'
                            ? 'ochre'
                            : l.status === 'sedang_keluar'
                              ? 'gold'
                              : 'navy'
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-[#243B64]">
                Pengumuman Asrama
              </h2>
              <button
                onClick={() => onNavigate('announcements')}
                className="text-xs font-medium text-[#243B64] hover:text-[#947439] inline-flex items-center gap-1 cursor-pointer"
              >
                Arsip <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {announcements.length === 0 ? (
              <p className="text-sm text-[#616773] py-6 text-center">
                Belum ada pengumuman terbaru.
              </p>
            ) : (
              <div className="space-y-3">
                {announcements.slice(0, 4).map((a) => (
                  <div key={a.id} className="pb-3 border-b border-[#F2F3F5] last:border-0">
                    <p className="text-sm font-medium text-[#243B64]">{a.title}</p>
                    <p className="text-xs text-[#616773] mt-1 line-clamp-2">{a.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // ORANG TUA / WALI DASHBOARD
  if (role === 'orang_tua') {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Portal Orang Tua / Wali`}
          subtitle={`Selamat datang, ${profile?.fullName}. Pantau keberadaan asrama, perizinan, dan pengumuman resmi untuk putra/putri Anda.`}
          actions={
            <button
              onClick={() => onNavigate('leaves')}
              className="px-4 py-2.5 rounded-lg bg-[#243B64] text-white text-sm font-medium hover:bg-[#1B2D4E] transition-colors cursor-pointer"
            >
              Konfirmasi Izin Anak
            </button>
          }
        />

        {students.length === 0 ? (
          <EmptyState
            title="Belum Ada Data Santri Terhubung"
            description="Akun wali santri Anda belum ditautkan ke profil santri. Hubungi Super Admin atau pengurus asrama untuk menautkan ID santri."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {students.map((st) => (
              <div key={st.id} className="bg-white border border-[#DFE2E8] rounded-xl p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#947439] font-medium tabular-nums">NIS {st.nis}</p>
                    <h2 className="font-display text-lg font-semibold text-[#243B64] mt-0.5">
                      {st.fullName}
                    </h2>
                    <p className="text-xs text-[#616773] mt-1">
                      Kelas {st.className} · {st.dormName || 'Belum ditempatkan'} ·{' '}
                      {st.roomLabel || '-'}
                    </p>
                  </div>
                  <StatusLabel
                    label={st.status.toUpperCase()}
                    tone={st.status === 'aktif' ? 'navy' : st.status === 'izin' ? 'gold' : 'ochre'}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-[#243B64] mb-4">
              Status Perizinan Putra/Putri
            </h2>
            {leaves.length === 0 ? (
              <p className="text-sm text-[#616773] py-6 text-center">Belum ada riwayat izin.</p>
            ) : (
              <div className="divide-y divide-[#F2F3F5]">
                {leaves.slice(0, 5).map((l) => (
                  <div key={l.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[#30343B]">
                        {l.studentName} — {l.destination}
                      </p>
                      <p className="text-xs text-[#616773] tabular-nums">
                        {l.outDate} s.d. {l.returnDate} ·{' '}
                        {l.parentConfirmed ? 'Sudah Dikonfirmasi Wali' : 'Menunggu Konfirmasi Wali'}
                      </p>
                    </div>
                    <StatusLabel
                      label={LEAVE_STATUS_LABELS[l.status]}
                      tone={l.status === 'terlambat_kembali' ? 'crimson' : 'navy'}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-[#243B64] mb-4">
              Pengumuman Resmi Asrama
            </h2>
            {announcements.length === 0 ? (
              <p className="text-sm text-[#616773] py-6 text-center">Belum ada pengumuman.</p>
            ) : (
              <div className="space-y-3">
                {announcements.slice(0, 4).map((a) => (
                  <div key={a.id} className="pb-3 border-b border-[#F2F3F5] last:border-0">
                    <p className="text-sm font-medium text-[#243B64]">{a.title}</p>
                    <p className="text-xs text-[#616773] mt-1">{a.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // KETUA KAMAR DASHBOARD
  if (role === 'ketua_kamar') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Dashboard Ketua Kamar"
          subtitle="Pantau anggota kamar, isi checklist kebersihan, dan laporkan kerusakan fasilitas atau kejadian harian."
          actions={
            <button
              onClick={() => onNavigate('cleaning')}
              className="px-4 py-2.5 rounded-lg bg-[#243B64] text-white text-sm font-medium hover:bg-[#1B2D4E] cursor-pointer"
            >
              Isi Checklist Kebersihan
            </button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricBlock label="Anggota Kamar Terdata" value={students.length} />
          <MetricBlock
            label="Laporan Kerusakan Terbuka"
            value={maintenance.filter((m) => m.status !== 'selesai').length}
            accent="gold"
          />
          <MetricBlock label="Kegiatan Terjadwal" value={schedules.length} accent="neutral" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-[#243B64] mb-4">
              Anggota Kamar Binaan
            </h2>
            {students.length === 0 ? (
              <p className="text-sm text-[#616773] py-6 text-center">
                Belum ada anggota kamar yang terhubung dengan ID kamar akun Anda.
              </p>
            ) : (
              <div className="divide-y divide-[#F2F3F5]">
                {students.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-[#30343B]">{s.fullName}</p>
                      <p className="text-xs text-[#616773] tabular-nums">
                        NIS {s.nis} · Kasur {s.bedCode || '-'}
                      </p>
                    </div>
                    <StatusLabel label={s.status} tone={s.status === 'aktif' ? 'navy' : 'gold'} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-[#243B64] mb-4">
              Pengumuman Kamar & Asrama
            </h2>
            {announcements.length === 0 ? (
              <p className="text-sm text-[#616773] py-6 text-center">Belum ada pengumuman.</p>
            ) : (
              <div className="space-y-3">
                {announcements.slice(0, 4).map((a) => (
                  <div key={a.id} className="pb-3 border-b border-[#F2F3F5] last:border-0">
                    <p className="text-sm font-medium text-[#243B64]">{a.title}</p>
                    <p className="text-xs text-[#616773] mt-1">{a.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // SUPER ADMIN / MUDIR / PENGURUS EXECUTIVE & OPERATIONAL DASHBOARD
  const totalSantri = students.filter((s) => s.status !== 'arsip').length;
  const totalPengurus = users.filter((u) =>
    ['pengurus', 'mudir', 'super_admin'].includes(u.role)
  ).length;
  const santriDiAsrama = students.filter((s) => s.status === 'aktif').length;
  const santriSedangIzin = leaves.filter((l) => l.status === 'sedang_keluar').length;
  const santriBelumKembali = leaves.filter((l) => l.status === 'terlambat_kembali').length;
  const izinMenunggu = leaves.filter((l) => l.status === 'menunggu').length;

  const occupancyData = dorms.map((d) => {
    const dormRooms = rooms.filter((r) => r.dormId === d.id);
    const terisi = dormRooms.reduce((sum, r) => sum + (r.occupiedCount || 0), 0);
    const kapasitas = dormRooms.reduce((sum, r) => sum + (r.capacity || 0), 0) || d.capacity;
    return {
      name: d.name.length > 14 ? `${d.name.slice(0, 14)}…` : d.name,
      Terisi: terisi,
      Kapasitas: kapasitas,
    };
  });

  const attendanceCounts = ['hadir', 'izin', 'sakit', 'terlambat', 'tidak_hadir'].map((key) => ({
    name:
      key === 'hadir'
        ? 'Hadir'
        : key === 'izin'
          ? 'Izin'
          : key === 'sakit'
            ? 'Sakit'
            : key === 'terlambat'
              ? 'Terlambat'
              : 'Tidak Hadir',
    value: attendances.filter((a) => a.status === key).length,
    color:
      key === 'hadir'
        ? CHART_NAVY
        : key === 'izin'
          ? CHART_GOLD
          : key === 'sakit'
            ? CHART_STEEL
            : key === 'terlambat'
              ? CHART_SLATE
              : CHART_CRIMSON,
  }));

  const hasAttendanceData = attendanceCounts.some((c) => c.value > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isExecutiveRole(role) ? 'Ringkasan Operasional Asrama' : 'Dashboard Pengurus'}
        subtitle={`Masuk sebagai ${profile?.fullName} (${ROLE_LABELS[role]}). Seluruh angka ditarik langsung dari Cloud Firestore.`}
        actions={
          <>
            <button
              onClick={() => onNavigate('leaves')}
              className="px-4 py-2.5 rounded-lg border border-[#DFE2E8] bg-white text-[#243B64] text-sm font-medium hover:bg-[#F5F0E6] transition-colors whitespace-nowrap cursor-pointer"
            >
              Proses Perizinan
            </button>
            <button
              onClick={() => onNavigate('attendance')}
              className="px-4 py-2.5 rounded-lg bg-[#243B64] text-white text-sm font-medium hover:bg-[#1B2D4E] transition-colors whitespace-nowrap cursor-pointer"
            >
              Catat Absensi
            </button>
          </>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock
          label="Total Santri Aktif"
          value={totalSantri}
          meta={`${students.filter((s) => s.status === 'arsip').length} arsip`}
        />
        <MetricBlock
          label="Gedung & Kamar"
          value={`${buildings.length} / ${rooms.length}`}
          meta={`${dorms.length} kompleks asrama`}
        />
        <MetricBlock
          label="Santri di Asrama"
          value={santriDiAsrama}
          meta={`${totalPengurus} akun pengelola`}
        />
        <MetricBlock
          label="Izin Menunggu"
          value={izinMenunggu}
          meta={`${santriSedangIzin} sedang keluar`}
          accent="gold"
        />
      </div>

      {/* Secondary Alert Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricBlock label="Sedang Izin Keluar" value={santriSedangIzin} accent="gold" />
        <MetricBlock
          label="Terlambat / Belum Kembali"
          value={santriBelumKembali}
          accent={santriBelumKembali > 0 ? 'crimson' : 'neutral'}
        />
        <MetricBlock
          label="Kerusakan Fasilitas"
          value={maintenance.filter((m) => m.status !== 'selesai').length}
          accent="neutral"
        />
        <MetricBlock
          label="Catatan Kejadian"
          value={incidents.length}
          accent={incidents.some((i) => i.status === 'dilaporkan') ? 'crimson' : 'neutral'}
        />
      </div>

      {/* Data Visualizations (Navy & Muted Gold — NO GREEN) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#DFE2E8] rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#243B64]">
                Penghuni & Kapasitas per Asrama
              </h2>
              <p className="text-xs text-[#616773] mt-0.5">
                Perbandingan tempat terisi terhadap kapasitas total kamar
              </p>
            </div>
            <button
              onClick={() => onNavigate('dorms')}
              className="text-xs font-medium text-[#243B64] hover:text-[#947439] cursor-pointer"
            >
              Kelola
            </button>
          </div>

          {occupancyData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center bg-[#F2F3F5]/60 rounded-lg p-6">
              <p className="text-sm font-medium text-[#243B64]">Data asrama belum tersedia</p>
              <p className="text-xs text-[#616773] mt-1">
                Tambahkan kompleks asrama dan kamar pada modul Gedung & Kamar untuk melihat grafik.
              </p>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={occupancyData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#30343B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#616773' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DFE2E8',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Terisi" fill={CHART_NAVY} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Kapasitas" fill={CHART_GOLD} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-[#DFE2E8] rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#243B64]">
                Rekap Status Absensi
              </h2>
              <p className="text-xs text-[#616773] mt-0.5">
                Dari {attendances.length} catatan terbaru
              </p>
            </div>
            <button
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-[#243B64] hover:text-[#947439] cursor-pointer"
            >
              Lihat
            </button>
          </div>

          {!hasAttendanceData ? (
            <div className="h-64 flex flex-col items-center justify-center text-center bg-[#F2F3F5]/60 rounded-lg p-6">
              <p className="text-sm font-medium text-[#243B64]">Belum ada catatan absensi</p>
              <p className="text-xs text-[#616773] mt-1">
                Mulai pencatatan absensi pagi atau malam untuk menampilkan distribusi kehadiran.
              </p>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={attendanceCounts.filter((i) => i.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {attendanceCounts
                      .filter((i) => i.value > 0)
                      .map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Operational Feeds */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-[#243B64] inline-flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#947439]" />
              Perizinan Terbaru
            </h2>
            <button
              onClick={() => onNavigate('leaves')}
              className="text-xs font-medium text-[#243B64] hover:text-[#947439] cursor-pointer"
            >
              Buka
            </button>
          </div>
          {leaves.length === 0 ? (
            <p className="text-xs text-[#616773] py-6 text-center">Belum ada permohonan izin.</p>
          ) : (
            <div className="divide-y divide-[#F2F3F5]">
              {leaves.slice(0, 4).map((l) => (
                <div key={l.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#30343B] truncate">{l.studentName}</p>
                    <p className="text-[11px] text-[#616773] truncate">{l.destination}</p>
                  </div>
                  <StatusLabel
                    label={LEAVE_STATUS_LABELS[l.status]}
                    tone={
                      l.status === 'terlambat_kembali' || l.status === 'ditolak'
                        ? 'crimson'
                        : l.status === 'menunggu'
                          ? 'ochre'
                          : 'navy'
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-[#243B64] inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#947439]" />
              Kejadian Terbaru
            </h2>
            <button
              onClick={() => onNavigate('discipline')}
              className="text-xs font-medium text-[#243B64] hover:text-[#947439] cursor-pointer"
            >
              Tindak Lanjut
            </button>
          </div>
          {incidents.length === 0 ? (
            <p className="text-xs text-[#616773] py-6 text-center">
              Tidak ada laporan kejadian terbaru.
            </p>
          ) : (
            <div className="divide-y divide-[#F2F3F5]">
              {incidents.slice(0, 4).map((inc) => (
                <div key={inc.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-[#30343B] truncate">{inc.studentName}</p>
                    <span className="text-[10px] text-[#616773] tabular-nums">{inc.date}</span>
                  </div>
                  <p className="text-[11px] text-[#616773] mt-0.5 truncate">
                    {INCIDENT_CATEGORY_LABELS[inc.category]} · {inc.location}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#DFE2E8] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-[#243B64] inline-flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#947439]" />
              Pengumuman Aktif
            </h2>
            <button
              onClick={() => onNavigate('announcements')}
              className="text-xs font-medium text-[#243B64] hover:text-[#947439] cursor-pointer"
            >
              Kelola
            </button>
          </div>
          {announcements.length === 0 ? (
            <p className="text-xs text-[#616773] py-6 text-center">Belum ada pengumuman.</p>
          ) : (
            <div className="divide-y divide-[#F2F3F5]">
              {announcements.slice(0, 4).map((a) => (
                <div key={a.id} className="py-2.5">
                  <p className="text-xs font-medium text-[#243B64] truncate">{a.title}</p>
                  <p className="text-[11px] text-[#616773] mt-0.5 line-clamp-2">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
