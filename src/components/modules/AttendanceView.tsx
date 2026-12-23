import { useEffect, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { Download, Loader2, Plus, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exportUtils';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import {
  ATTENDANCE_STATUS_LABELS,
  type Attendance,
  type AttendanceStatus,
  type Student,
} from '../../types/simas';
import {
  btnPrimary,
  btnSecondary,
  EmptyState,
  Field,
  inputCls,
  Modal,
  PageHeader,
  StatusLabel,
} from '../ui/Common';
import { useToast } from '../ui/ToastProvider';

const STATUS_OPTIONS: AttendanceStatus[] = [
  'hadir',
  'tidak_hadir',
  'izin',
  'sakit',
  'terlambat',
  'belum_kembali',
];

export function AttendanceView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const role = profile?.role || 'santri';
  const canRecord = isStaffRole(role) || role === 'ketua_kamar';

  const [records, setRecords] = useState<Attendance[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState('');
  const [sessionFilter, setSessionFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    studentId: '',
    date: new Date().toISOString().slice(0, 10),
    sessionType: 'pagi' as Attendance['sessionType'],
    status: 'hadir' as AttendanceStatus,
    notes: '',
  });

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      let aQuery;
      if (canRecord) {
        aQuery = query(collection(db, 'attendances'), orderBy('date', 'desc'), limit(200));
      } else {
        aQuery = query(
          collection(db, 'attendances'),
          where('recordedBy', '==', profile.uid),
          limit(50)
        );
      }
      const aSnap = await getDocs(aQuery);
      setRecords(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attendance, 'id'>) })));

      if (canRecord) {
        const sQuery =
          role === 'ketua_kamar' && profile.assignedRoomId
            ? query(
                collection(db, 'students'),
                where('roomId', '==', profile.assignedRoomId),
                limit(60)
              )
            : query(collection(db, 'students'), limit(200));
        const sSnap = await getDocs(sQuery);
        setStudents(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'attendances');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, role]);

  const handleRecord = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !canRecord) return;
    const student = students.find((s) => s.id === form.studentId);
    if (!student) {
      notify('Pilih Santri', 'Silakan pilih santri yang dicatat.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'attendances'), {
        studentId: student.id,
        studentName: student.fullName,
        dormId: student.dormId || '',
        roomId: student.roomId || '',
        date: form.date,
        sessionType: form.sessionType,
        status: form.status,
        notes: form.notes.trim().slice(0, 300),
        recordedBy: profile.uid,
        recordedByName: profile.fullName,
        createdAt: serverTimestamp(),
      });
      notify('Absensi Dicatat', `${student.fullName} — ${ATTENDANCE_STATUS_LABELS[form.status]}`, 'navy');
      setModalOpen(false);
      setForm({ ...form, notes: '' });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'attendances');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = records.filter((r) => {
    const matchDate = !dateFilter || r.date === dateFilter;
    const matchSession = sessionFilter === 'all' || r.sessionType === sessionFilter;
    const matchSearch =
      !search ||
      r.studentName.toLowerCase().includes(search.toLowerCase()) ||
      (r.notes || '').toLowerCase().includes(search.toLowerCase());
    return matchDate && matchSession && matchSearch;
  });

  const headers = ['Tanggal', 'Sesi', 'Nama Santri', 'Status', 'Catatan', 'Pencatat'];
  const rows = filtered.map((r) => [
    r.date,
    r.sessionType.toUpperCase(),
    r.studentName,
    ATTENDANCE_STATUS_LABELS[r.status],
    r.notes || '-',
    r.recordedByName || '-',
  ]);

  const statusTone = (status: AttendanceStatus) => {
    if (status === 'hadir') return 'navy';
    if (status === 'izin' || status === 'sakit') return 'gold';
    if (status === 'terlambat') return 'ochre';
    return 'crimson';
  };

  return (
    <div>
      <PageHeader
        title="Absensi Santri"
        subtitle="Pencatatan kehadiran sesi pagi, malam, kegiatan, dan absensi khusus dengan status lengkap."
        actions={
          canRecord && (
            <button onClick={() => setModalOpen(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Catat Absensi
            </button>
          )
        }
      />

      <div className="bg-white border border-[#DFE2E8] rounded-xl p-4 mb-5 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-[#616773] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama santri..."
              className={`${inputCls} pl-10`}
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className={`${inputCls} sm:w-44`}
          />
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className={`${inputCls} sm:w-40`}
          >
            <option value="all">Semua Sesi</option>
            <option value="pagi">Pagi</option>
            <option value="malam">Malam</option>
            <option value="kegiatan">Kegiatan</option>
            <option value="khusus">Khusus</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => exportToCSV('absensi-simas', headers, rows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#DFE2E8] text-[#243B64] hover:bg-[#F5F0E6] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            onClick={() => exportToExcel('absensi-simas', 'Absensi', headers, rows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#DFE2E8] text-[#243B64] hover:bg-[#F5F0E6] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            onClick={() =>
              exportToPDF('absensi-simas', 'Laporan Absensi Santri', 'SIMAS Pesantren', headers, rows)
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#DFE2E8] text-[#243B64] hover:bg-[#F5F0E6] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum Ada Catatan Absensi"
          description="Pilih tanggal atau klik tombol Catat Absensi untuk merekam kehadiran santri pada sesi pagi, malam, atau kegiatan."
        />
      ) : (
        <div className="bg-white border border-[#DFE2E8] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F0E6]/60 border-b border-[#DFE2E8] text-xs font-semibold text-[#243B64]">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Sesi</th>
                  <th className="py-3 px-4">Nama Santri</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Catatan</th>
                  <th className="py-3 px-4">Pencatat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-sm">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F5F0E6]/25">
                    <td className="py-3 px-4 text-xs tabular-nums text-[#616773]">{r.date}</td>
                    <td className="py-3 px-4 text-xs capitalize text-[#30343B]">{r.sessionType}</td>
                    <td className="py-3 px-4 font-medium text-[#30343B]">{r.studentName}</td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        label={ATTENDANCE_STATUS_LABELS[r.status]}
                        tone={statusTone(r.status)}
                      />
                    </td>
                    <td className="py-3 px-4 text-xs text-[#616773]">{r.notes || '-'}</td>
                    <td className="py-3 px-4 text-xs text-[#616773]">{r.recordedByName || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Absensi Santri">
        <form onSubmit={handleRecord} className="space-y-4">
          <Field label="Pilih Santri" required>
            <select
              required
              value={form.studentId}
              onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              className={inputCls}
            >
              <option value="">-- Pilih santri --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} (NIS {s.nis})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tanggal" required>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Sesi Absensi" required>
              <select
                value={form.sessionType}
                onChange={(e) =>
                  setForm({ ...form, sessionType: e.target.value as Attendance['sessionType'] })
                }
                className={inputCls}
              >
                <option value="pagi">Absensi Pagi</option>
                <option value="malam">Absensi Malam</option>
                <option value="kegiatan">Absensi Kegiatan</option>
                <option value="khusus">Absensi Khusus</option>
              </select>
            </Field>
          </div>
          <Field label="Status Kehadiran" required>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as AttendanceStatus })}
              className={inputCls}
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {ATTENDANCE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Catatan">
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
              placeholder="Opsional: keterangan sakit, izin, atau koreksi"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Absensi
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
