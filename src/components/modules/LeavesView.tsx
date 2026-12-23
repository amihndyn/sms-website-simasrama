import { useEffect, useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle,
  Loader2,
  LogIn,
  LogOut as LogOutIcon,
  Plus,
  QrCode,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  db,
  generateQrToken,
  handleFirestoreError,
  OperationType,
  recordAuditLog,
} from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  type LeaveRequest,
  type LeaveStatus,
  type LeaveType,
  type Student,
} from '../../types/simas';
import {
  btnGold,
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

export function LeavesView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const role = profile?.role || 'santri';
  const isStaff = isStaffRole(role);

  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [qrModal, setQrModal] = useState<LeaveRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    studentId: '',
    studentNameManual: '',
    leaveType: 'pulang' as LeaveType,
    reason: '',
    destination: '',
    destinationAddress: '',
    outDate: new Date().toISOString().slice(0, 10),
    outTime: '08:00',
    returnDate: new Date().toISOString().slice(0, 10),
    returnTime: '17:00',
    escortName: '',
    escortPhone: '',
  });

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      let lQuery;
      if (isStaff) {
        lQuery = query(collection(db, 'leave_requests'), orderBy('createdAt', 'desc'), limit(200));
        const sSnap = await getDocs(query(collection(db, 'students'), limit(200)));
        setStudents(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
      } else if (role === 'orang_tua' && (profile.linkedStudentIds?.length || 0) > 0) {
        lQuery = query(
          collection(db, 'leave_requests'),
          where('studentId', 'in', (profile.linkedStudentIds || []).slice(0, 10)),
          limit(50)
        );
      } else {
        lQuery = query(
          collection(db, 'leave_requests'),
          where('createdBy', '==', profile.uid),
          limit(50)
        );
      }
      const lSnap = await getDocs(lQuery);
      setLeaves(lSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequest, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'leave_requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, role]);

  const handleSubmitLeave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const selectedStudent = students.find((s) => s.id === form.studentId);
    const sId = selectedStudent ? selectedStudent.id : profile.uid;
    const sName = selectedStudent
      ? selectedStudent.fullName
      : form.studentNameManual.trim() || profile.fullName;

    setSubmitting(true);
    try {
      const ref = await addDoc(collection(db, 'leave_requests'), {
        studentId: sId,
        studentName: sName.slice(0, 120),
        studentUserId: selectedStudent?.userId || profile.uid,
        dormId: selectedStudent?.dormId || profile.assignedDormId || '',
        roomId: selectedStudent?.roomId || profile.assignedRoomId || '',
        leaveType: form.leaveType,
        reason: form.reason.trim().slice(0, 400),
        destination: form.destination.trim().slice(0, 200),
        destinationAddress: form.destinationAddress.trim().slice(0, 300),
        outDate: form.outDate,
        outTime: form.outTime,
        returnDate: form.returnDate,
        returnTime: form.returnTime,
        escortName: form.escortName.trim().slice(0, 120),
        escortPhone: form.escortPhone.trim().slice(0, 32),
        status: 'menunggu' as LeaveStatus,
        qrToken: generateQrToken('IZN'),
        parentConfirmed: false,
        approvedByName: '',
        checkOutAt: '',
        checkInAt: '',
        reviewNotes: '',
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: 'CREATE_LEAVE',
        targetType: 'leave_requests',
        targetId: ref.id,
        summary: `Mengajukan izin ${LEAVE_TYPE_LABELS[form.leaveType]} untuk ${sName}`,
      });

      notify('Pengajuan Izin Terkirim', `Menunggu verifikasi untuk ${sName}.`, 'navy');
      setModalOpen(false);
      setForm({
        ...form,
        reason: '',
        destination: '',
        destinationAddress: '',
        escortName: '',
        escortPhone: '',
      });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'leave_requests');
    } finally {
      setSubmitting(false);
    }
  };

  const updateLeaveStatus = async (leave: LeaveRequest, nextStatus: LeaveStatus) => {
    if (!profile) return;
    try {
      const updates: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };
      if (nextStatus === 'disetujui') {
        updates.approvedByName = profile.fullName;
        if (!leave.qrToken) updates.qrToken = generateQrToken('IZN');
      } else if (nextStatus === 'sedang_keluar') {
        updates.checkOutAt = new Date().toISOString();
      } else if (nextStatus === 'sudah_kembali') {
        updates.checkInAt = new Date().toISOString();
      }
      await updateDoc(doc(db, 'leave_requests', leave.id), updates);

      // Update student status if linked and staff
      if (isStaff && leave.studentId && leave.studentId !== leave.createdBy) {
        if (nextStatus === 'sedang_keluar') {
          updateDoc(doc(db, 'students', leave.studentId), { status: 'izin' }).catch(() => {});
        } else if (nextStatus === 'sudah_kembali') {
          updateDoc(doc(db, 'students', leave.studentId), { status: 'aktif' }).catch(() => {});
        }
      }

      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: `LEAVE_${nextStatus.toUpperCase()}`,
        targetType: 'leave_requests',
        targetId: leave.id,
        summary: `Mengubah status izin ${leave.studentName} menjadi ${LEAVE_STATUS_LABELS[nextStatus]}`,
      });
      notify('Status Izin Diperbarui', `${leave.studentName} → ${LEAVE_STATUS_LABELS[nextStatus]}`, 'navy');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `leave_requests/${leave.id}`);
    }
  };

  const confirmByParent = async (leave: LeaveRequest) => {
    try {
      await updateDoc(doc(db, 'leave_requests', leave.id), {
        parentConfirmed: true,
        updatedAt: serverTimestamp(),
      });
      notify('Konfirmasi Wali Tercatat', `Izin ${leave.studentName} telah dikonfirmasi.`, 'gold');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `leave_requests/${leave.id}`);
    }
  };

  const filtered = leaves.filter((l) => statusFilter === 'all' || l.status === statusFilter);

  const toneForStatus = (st: LeaveStatus) => {
    if (st === 'ditolak' || st === 'terlambat_kembali') return 'crimson';
    if (st === 'menunggu') return 'ochre';
    if (st === 'sedang_keluar') return 'gold';
    if (st === 'dibatalkan' || st === 'draft') return 'muted';
    return 'navy';
  };

  return (
    <div>
      <PageHeader
        title="Manajemen Perizinan Keluar-Masuk"
        subtitle="Alur persetujuan terstruktur mulai dari pengajuan, konfirmasi wali, persetujuan pengurus/mudir, bukti QR, hingga check-out dan check-in."
        actions={
          role !== 'orang_tua' && (
            <button onClick={() => setModalOpen(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Ajukan Izin Baru
            </button>
          )
        }
      />

      <div className="flex flex-wrap gap-1.5 mb-5">
        {['all', 'menunggu', 'disetujui', 'sedang_keluar', 'terlambat_kembali', 'sudah_kembali', 'ditolak'].map(
          (st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'bg-[#243B64] text-white'
                  : 'bg-white border border-[#DFE2E8] text-[#616773] hover:text-[#243B64]'
              }`}
            >
              {st === 'all' ? 'Semua' : LEAVE_STATUS_LABELS[st as LeaveStatus]}
            </button>
          )
        )}
      </div>

      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum Ada Data Perizinan"
          description="Pengajuan izin keluar-masuk santri beserta kode verifikasi QR akan tampil di sini."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((leave) => (
            <div
              key={leave.id}
              className="bg-white border border-[#DFE2E8] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-base font-semibold text-[#243B64]">
                    {leave.studentName}
                  </h3>
                  <StatusLabel
                    label={LEAVE_STATUS_LABELS[leave.status]}
                    tone={toneForStatus(leave.status)}
                  />
                  {leave.parentConfirmed && (
                    <span className="text-xs text-[#947439] font-medium">
                      · Dikonfirmasi Wali
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#30343B]">
                  {LEAVE_TYPE_LABELS[leave.leaveType]} — {leave.destination}
                </p>
                <p className="text-xs text-[#616773]">
                  Alasan: {leave.reason} · Penjemput: {leave.escortName || '-'} ({leave.escortPhone || '-'})
                </p>
                <p className="text-xs text-[#616773] tabular-nums">
                  Keluar: {leave.outDate} {leave.outTime || ''} · Kembali: {leave.returnDate}{' '}
                  {leave.returnTime || ''}
                  {leave.approvedByName ? ` · Disetujui oleh ${leave.approvedByName}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {leave.qrToken && ['disetujui', 'sedang_keluar', 'sudah_kembali'].includes(leave.status) && (
                  <button
                    onClick={() => setQrModal(leave)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#C6A66B] bg-[#F5F0E6] text-[#243B64] hover:bg-[#EBE3D3] cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" /> Bukti QR
                  </button>
                )}

                {role === 'orang_tua' && !leave.parentConfirmed && leave.status === 'menunggu' && (
                  <button onClick={() => confirmByParent(leave)} className={btnGold}>
                    Konfirmasi Wali
                  </button>
                )}

                {isStaff && leave.status === 'menunggu' && (
                  <>
                    <button
                      onClick={() => updateLeaveStatus(leave, 'disetujui')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#243B64] text-white hover:bg-[#1B2D4E] cursor-pointer"
                    >
                      <CheckCircle className="w-3.5 h-3.5" /> Setujui
                    </button>
                    <button
                      onClick={() => updateLeaveStatus(leave, 'ditolak')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E5B8B8] text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Tolak
                    </button>
                  </>
                )}

                {isStaff && leave.status === 'disetujui' && (
                  <button
                    onClick={() => updateLeaveStatus(leave, 'sedang_keluar')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#C6A66B] text-[#1B2D4E] hover:bg-[#B89557] cursor-pointer"
                  >
                    <LogOutIcon className="w-3.5 h-3.5" /> Catat Check-Out
                  </button>
                )}

                {isStaff && (leave.status === 'sedang_keluar' || leave.status === 'terlambat_kembali') && (
                  <>
                    <button
                      onClick={() => updateLeaveStatus(leave, 'sudah_kembali')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#243B64] text-white hover:bg-[#1B2D4E] cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" /> Catat Check-In
                    </button>
                    {leave.status === 'sedang_keluar' && (
                      <button
                        onClick={() => updateLeaveStatus(leave, 'terlambat_kembali')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E5B8B8] text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                      >
                        Tandai Terlambat
                      </button>
                    )}
                  </>
                )}

                {!isStaff &&
                  leave.createdBy === profile?.uid &&
                  ['draft', 'menunggu'].includes(leave.status) && (
                    <button
                      onClick={() => updateLeaveStatus(leave, 'dibatalkan')}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-[#DFE2E8] text-[#616773] hover:text-[#991B1B] cursor-pointer"
                    >
                      Batalkan
                    </button>
                  )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Leave Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Pengajuan Izin Keluar-Masuk"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmitLeave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {isStaff ? (
              <Field label="Santri" required>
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
            ) : (
              <Field label="Nama Santri">
                <input
                  value={form.studentNameManual || profile?.fullName || ''}
                  onChange={(e) => setForm({ ...form, studentNameManual: e.target.value })}
                  className={inputCls}
                />
              </Field>
            )}
            <Field label="Jenis Izin" required>
              <select
                value={form.leaveType}
                onChange={(e) => setForm({ ...form, leaveType: e.target.value as LeaveType })}
                className={inputCls}
              >
                {Object.entries(LEAVE_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Tujuan" required>
            <input
              required
              value={form.destination}
              onChange={(e) => setForm({ ...form, destination: e.target.value })}
              className={inputCls}
              placeholder="Kota / lokasi tujuan"
            />
          </Field>
          <Field label="Alasan Izin" required>
            <textarea
              required
              rows={2}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className={inputCls}
              placeholder="Jelaskan keperluan izin secara singkat"
            />
          </Field>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Tgl Keluar" required>
              <input
                type="date"
                required
                value={form.outDate}
                onChange={(e) => setForm({ ...form, outDate: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Jam Keluar">
              <input
                type="time"
                value={form.outTime}
                onChange={(e) => setForm({ ...form, outTime: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Tgl Kembali" required>
              <input
                type="date"
                required
                value={form.returnDate}
                onChange={(e) => setForm({ ...form, returnDate: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Jam Kembali">
              <input
                type="time"
                value={form.returnTime}
                onChange={(e) => setForm({ ...form, returnTime: e.target.value })}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Pendamping / Penjemput">
              <input
                value={form.escortName}
                onChange={(e) => setForm({ ...form, escortName: e.target.value })}
                className={inputCls}
                placeholder="Nama wali / penjemput"
              />
            </Field>
            <Field label="Kontak Penjemput">
              <input
                value={form.escortPhone}
                onChange={(e) => setForm({ ...form, escortPhone: e.target.value })}
                className={inputCls}
                placeholder="08xxxxxxxxxx"
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Kirim Pengajuan
            </button>
          </div>
        </form>
      </Modal>

      {/* QR Leave Pass Modal */}
      <Modal
        open={!!qrModal}
        onClose={() => setQrModal(null)}
        title="Bukti Izin Keluar Digital"
        subtitle="Tunjukkan QR verifikasi ini kepada petugas gerbang saat check-out dan check-in."
        maxWidth="max-w-sm"
      >
        {qrModal && (
          <div className="text-center space-y-4">
            <div className="inline-block p-4 bg-[#F5F0E6] border border-[#C6A66B] rounded-xl">
              <QRCodeSVG
                value={`SIMAS:${qrModal.qrToken || qrModal.id}`}
                size={180}
                fgColor="#243B64"
                bgColor="#F5F0E6"
              />
            </div>
            <div>
              <p className="font-display text-base font-semibold text-[#243B64]">
                {qrModal.studentName}
              </p>
              <p className="text-xs text-[#616773] mt-0.5">
                {LEAVE_TYPE_LABELS[qrModal.leaveType]} · {qrModal.destination}
              </p>
              <p className="text-xs text-[#616773] tabular-nums mt-1">
                {qrModal.outDate} {qrModal.outTime} — {qrModal.returnDate} {qrModal.returnTime}
              </p>
              <p className="font-mono text-[11px] text-[#947439] mt-2 break-all">
                Token: {qrModal.qrToken}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
