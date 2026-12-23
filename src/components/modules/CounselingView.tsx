import { useEffect, useState, type FormEvent } from 'react';
import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { Loader2, Lock, Plus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, handleFirestoreError, OperationType, recordAuditLog } from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import type { CounselingRecord, Student } from '../../types/simas';
import { btnPrimary, btnSecondary, EmptyState, Field, inputCls, Modal, PageHeader } from '../ui/Common';
import { useToast } from '../ui/ToastProvider';

export function CounselingView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const allowed = profile ? isStaffRole(profile.role) : false;

  const [records, setRecords] = useState<CounselingRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    studentId: '',
    date: new Date().toISOString().slice(0, 10),
    topic: '',
    notes: '',
    recommendation: '',
  });

  const loadData = async () => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [cSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'counseling_records'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'students'), limit(200))),
      ]);
      setRecords(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CounselingRecord, 'id'>) })));
      setStudents(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'counseling_records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  if (!allowed) {
    return (
      <EmptyState
        title="Akses Terbatas"
        description="Modul Konseling dan Pendampingan hanya dapat diakses oleh Super Admin, Mudir, dan Pengurus / Pembina."
      />
    );
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const student = students.find((s) => s.id === form.studentId);
    if (!student) {
      notify('Pilih Santri', 'Silakan pilih santri untuk catatan pendampingan.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const ref = await addDoc(collection(db, 'counseling_records'), {
        studentId: student.id,
        studentName: student.fullName,
        counselorId: profile.uid,
        counselorName: profile.fullName,
        date: form.date,
        topic: form.topic.trim().slice(0, 160),
        notes: form.notes.trim().slice(0, 1500),
        recommendation: form.recommendation.trim().slice(0, 800),
        createdAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: 'CREATE_COUNSELING',
        targetType: 'counseling_records',
        targetId: ref.id,
        summary: `Menambahkan catatan konseling tertutup (topik: ${form.topic})`,
      });
      notify('Catatan Konseling Tersimpan', 'Akses dikunci khusus pembina berwenang.', 'navy');
      setModalOpen(false);
      setForm({ studentId: '', date: new Date().toISOString().slice(0, 10), topic: '', notes: '', recommendation: '' });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'counseling_records');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Konseling & Pendampingan"
        subtitle="Catatan rahasia pendampingan santri yang hanya dapat dibaca oleh Super Admin, Kepala Asrama (Mudir), dan Pengurus."
        actions={
          <button onClick={() => setModalOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" /> Tambah Sesi Konseling
          </button>
        }
      />

      <div className="mb-5 p-3.5 rounded-xl bg-[#E8EDF5] border border-[#243B64]/20 flex items-center gap-2.5 text-xs text-[#243B64]">
        <Lock className="w-4 h-4 shrink-0" />
        <span>
          Dilindungi oleh Firestore Security Rules. Santri, ketua kamar, dan wali tidak memiliki izin
          baca pada koleksi ini.
        </span>
      </div>

      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : records.length === 0 ? (
        <EmptyState
          title="Belum Ada Catatan Konseling"
          description="Tambahkan sesi pendampingan santri untuk mendokumentasikan topik, catatan, dan rekomendasi tindak lanjut."
        />
      ) : (
        <div className="space-y-3">
          {records.map((rec) => (
            <div key={rec.id} className="bg-white border border-[#DFE2E8] rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#243B64]">
                  {rec.studentName} — {rec.topic}
                </h3>
                <span className="text-xs text-[#616773] tabular-nums">
                  {rec.date} · Pembina: {rec.counselorName}
                </span>
              </div>
              <p className="text-sm text-[#30343B] mt-3 leading-relaxed whitespace-pre-line">
                {rec.notes}
              </p>
              {rec.recommendation && (
                <p className="text-xs text-[#947439] mt-3 pt-3 border-t border-[#F2F3F5]">
                  <strong className="text-[#243B64]">Rekomendasi:</strong> {rec.recommendation}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Sesi Konseling">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
          <Field label="Topik Umum" required>
            <input
              required
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              className={inputCls}
              placeholder="Adaptasi asrama / motivasi belajar"
            />
          </Field>
          <Field label="Catatan Pendampingan" required>
            <textarea
              required
              rows={4}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Rekomendasi Tindak Lanjut">
            <textarea
              rows={2}
              value={form.recommendation}
              onChange={(e) => setForm({ ...form, recommendation: e.target.value })}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Catatan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
