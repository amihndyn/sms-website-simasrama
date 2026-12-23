import { useEffect, useState, type FormEvent } from 'react';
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
import { Loader2, Plus, Shield } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, handleFirestoreError, OperationType, recordAuditLog } from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import {
  INCIDENT_CATEGORY_LABELS,
  type IncidentRecord,
  type Student,
} from '../../types/simas';
import { btnPrimary, btnSecondary, EmptyState, Field, inputCls, Modal, PageHeader, StatusLabel } from '../ui/Common';
import { useToast } from '../ui/ToastProvider';

const STATUS_LABELS: Record<IncidentRecord['status'], string> = {
  dilaporkan: 'Dilaporkan',
  diproses: 'Diproses',
  pembinaan: 'Dalam Pembinaan',
  selesai: 'Selesai',
};

export function DisciplineView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const role = profile?.role || 'santri';
  const isStaff = isStaffRole(role);

  const [records, setRecords] = useState<IncidentRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [followTarget, setFollowTarget] = useState<IncidentRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    studentId: '',
    studentNameManual: '',
    category: 'keterlambatan' as IncidentRecord['category'],
    date: new Date().toISOString().slice(0, 10),
    location: '',
    chronology: '',
    initialAction: '',
  });
  const [followForm, setFollowForm] = useState({
    status: 'pembinaan' as IncidentRecord['status'],
    followUp: '',
  });

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const q = isStaff
        ? query(collection(db, 'incident_records'), orderBy('createdAt', 'desc'), limit(100))
        : query(
            collection(db, 'incident_records'),
            where('reporterId', '==', profile.uid),
            limit(50)
          );
      const snap = await getDocs(q);
      setRecords(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IncidentRecord, 'id'>) })));

      if (isStaff) {
        const sSnap = await getDocs(query(collection(db, 'students'), limit(200)));
        setStudents(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'incident_records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, role]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const student = students.find((s) => s.id === form.studentId);
    const sName = student ? student.fullName : form.studentNameManual.trim();
    if (!sName) {
      notify('Nama Santri Wajib Diisi', 'Pilih santri atau ketik nama.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const ref = await addDoc(collection(db, 'incident_records'), {
        studentId: student?.id || '',
        studentName: sName.slice(0, 120),
        dormId: student?.dormId || profile.assignedDormId || '',
        roomId: student?.roomId || profile.assignedRoomId || '',
        category: form.category,
        date: form.date,
        location: form.location.trim().slice(0, 120),
        chronology: form.chronology.trim().slice(0, 1200),
        initialAction: form.initialAction.trim().slice(0, 400),
        followUp: '',
        status: 'dilaporkan',
        reporterId: profile.uid,
        reporterName: profile.fullName,
        createdAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: 'CREATE_INCIDENT',
        targetType: 'incident_records',
        targetId: ref.id,
        summary: `Mencatat kejadian (${INCIDENT_CATEGORY_LABELS[form.category]}) di ${form.location}`,
      });
      notify('Laporan Kejadian Tersimpan', 'Data hanya dapat diakses oleh pihak berwenang.', 'navy');
      setModalOpen(false);
      setForm({ ...form, studentId: '', studentNameManual: '', location: '', chronology: '', initialAction: '' });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'incident_records');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!followTarget || !isStaff || !profile) return;
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'incident_records', followTarget.id), {
        status: followForm.status,
        followUp: followForm.followUp.trim().slice(0, 600),
      });
      notify('Tindak Lanjut Disimpan', `${followTarget.studentName} → ${STATUS_LABELS[followForm.status]}`, 'navy');
      setFollowTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `incident_records/${followTarget.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Kedisiplinan & Pembinaan"
        subtitle="Pencatatan kejadian, klarifikasi, dan pembinaan santri secara tertutup tanpa sanksi otomatis maupun publikasi terbuka."
        actions={
          <button onClick={() => setModalOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Laporkan Kejadian
          </button>
        }
      />

      <div className="mb-5 p-3.5 rounded-xl bg-[#F5F0E6] border border-[#DFD4BC] flex items-center gap-2.5 text-xs text-[#30343B]">
        <Shield className="w-4 h-4 text-[#947439] shrink-0" />
        <span>
          Catatan kedisiplinan bersifat terbatas. Ketua kamar hanya dapat melaporkan kejadian tanpa
          hak memberi sanksi atau mengubah catatan pembinaan.
        </span>
      </div>

      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : records.length === 0 ? (
        <EmptyState
          title="Belum Ada Laporan Kejadian"
          description="Seluruh catatan kejadian dan tindak lanjut pembinaan akan tersimpan aman dan terbatas di sini."
        />
      ) : (
        <div className="space-y-3">
          {records.map((rec) => (
            <div key={rec.id} className="bg-white border border-[#DFE2E8] rounded-xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h3 className="font-display text-base font-semibold text-[#243B64]">
                      {rec.studentName}
                    </h3>
                    <StatusLabel
                      label={STATUS_LABELS[rec.status]}
                      tone={
                        rec.status === 'dilaporkan'
                          ? 'crimson'
                          : rec.status === 'diproses'
                            ? 'ochre'
                            : rec.status === 'pembinaan'
                              ? 'gold'
                              : 'navy'
                      }
                    />
                  </div>
                  <p className="text-xs text-[#616773] tabular-nums">
                    {INCIDENT_CATEGORY_LABELS[rec.category]} · {rec.date} · {rec.location} · Pelapor:{' '}
                    {rec.reporterName || '-'}
                  </p>
                </div>
                {isStaff && (
                  <button
                    onClick={() => {
                      setFollowForm({ status: rec.status, followUp: rec.followUp || '' });
                      setFollowTarget(rec);
                    }}
                    className={btnSecondary}
                  >
                    Tindak Lanjut
                  </button>
                )}
              </div>
              <p className="text-sm text-[#30343B] mt-3 leading-relaxed">{rec.chronology}</p>
              {(rec.initialAction || rec.followUp) && (
                <div className="mt-3 pt-3 border-t border-[#F2F3F5] text-xs text-[#616773] space-y-1">
                  {rec.initialAction && (
                    <p>
                      <strong className="text-[#30343B]">Tindakan Awal:</strong> {rec.initialAction}
                    </p>
                  )}
                  {rec.followUp && (
                    <p>
                      <strong className="text-[#243B64]">Catatan Pembinaan:</strong> {rec.followUp}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Laporan Kejadian">
        <form onSubmit={handleCreate} className="space-y-4">
          {isStaff ? (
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
          ) : (
            <Field label="Nama Santri Terkait" required>
              <input
                required
                value={form.studentNameManual}
                onChange={(e) => setForm({ ...form, studentNameManual: e.target.value })}
                className={inputCls}
              />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kategori" required>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as IncidentRecord['category'] })
                }
                className={inputCls}
              >
                {Object.entries(INCIDENT_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal" required>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Lokasi Kejadian" required>
            <input
              required
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className={inputCls}
              placeholder="Koridor Lt. 2 / Halaman Masjid"
            />
          </Field>
          <Field label="Kronologi Objektif" required>
            <textarea
              required
              rows={3}
              value={form.chronology}
              onChange={(e) => setForm({ ...form, chronology: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Tindakan Awal">
            <input
              value={form.initialAction}
              onChange={(e) => setForm({ ...form, initialAction: e.target.value })}
              className={inputCls}
              placeholder="Contoh: Diberi teguran lisan dan diarahkan ke musyrif"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Kirim Laporan
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!followTarget}
        onClose={() => setFollowTarget(null)}
        title={`Tindak Lanjut: ${followTarget?.studentName || ''}`}
      >
        <form onSubmit={handleFollowUp} className="space-y-4">
          <Field label="Status Penanganan" required>
            <select
              value={followForm.status}
              onChange={(e) =>
                setFollowForm({ ...followForm, status: e.target.value as IncidentRecord['status'] })
              }
              className={inputCls}
            >
              <option value="dilaporkan">Dilaporkan</option>
              <option value="diproses">Diproses / Klarifikasi</option>
              <option value="pembinaan">Dalam Pembinaan</option>
              <option value="selesai">Selesai</option>
            </select>
          </Field>
          <Field label="Catatan Pembinaan & Klarifikasi" required>
            <textarea
              required
              rows={3}
              value={followForm.followUp}
              onChange={(e) => setFollowForm({ ...followForm, followUp: e.target.value })}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setFollowTarget(null)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Pembinaan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
