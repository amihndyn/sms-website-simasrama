import { useEffect, useState, type FormEvent } from 'react';
import { addDoc, collection, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Loader2, Plus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import type { CleaningRecord, Room } from '../../types/simas';
import { btnPrimary, btnSecondary, EmptyState, Field, inputCls, Modal, PageHeader, StatusLabel } from '../ui/Common';
import { useToast } from '../ui/ToastProvider';

const AREA_LABELS: Record<CleaningRecord['area'], string> = {
  kamar: 'Kamar Tidur',
  kamar_mandi: 'Kamar Mandi',
  lingkungan: 'Lingkungan Sekitar',
  koridor: 'Koridor / Teras',
};

const STATUS_LABELS: Record<CleaningRecord['status'], string> = {
  selesai: 'Selesai',
  belum_selesai: 'Belum Selesai',
  perlu_perbaikan: 'Perlu Perbaikan',
};

export function CleaningView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const canInput = profile ? isStaffRole(profile.role) || profile.role === 'ketua_kamar' : false;

  const [records, setRecords] = useState<CleaningRecord[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    roomId: '',
    roomLabelManual: '',
    date: new Date().toISOString().slice(0, 10),
    area: 'kamar' as CleaningRecord['area'],
    status: 'selesai' as CleaningRecord['status'],
    picName: '',
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [cSnap, rSnap] = await Promise.all([
        getDocs(query(collection(db, 'cleaning_records'), orderBy('date', 'desc'), limit(120))),
        getDocs(query(collection(db, 'rooms'), limit(120))),
      ]);
      setRecords(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CleaningRecord, 'id'>) })));
      setRooms(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Room, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'cleaning_records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !canInput) return;
    const room = rooms.find((r) => r.id === form.roomId);
    const roomLabel = room
      ? `${room.buildingName || 'Gedung'} · Kamar ${room.roomNumber}`
      : form.roomLabelManual.trim() || 'Area Umum';

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'cleaning_records'), {
        dormId: room?.dormId || profile.assignedDormId || '',
        roomId: room?.id || profile.assignedRoomId || '',
        roomLabel: roomLabel.slice(0, 120),
        date: form.date,
        area: form.area,
        status: form.status,
        picName: form.picName.trim().slice(0, 120) || profile.fullName,
        inspectorName: isStaffRole(profile.role) ? profile.fullName : '',
        notes: form.notes.trim().slice(0, 400),
        recordedBy: profile.uid,
        createdAt: serverTimestamp(),
      });
      notify('Checklist Kebersihan Disimpan', `${roomLabel} — ${STATUS_LABELS[form.status]}`, 'navy');
      setModalOpen(false);
      setForm({ ...form, notes: '' });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'cleaning_records');
    } finally {
      setSubmitting(false);
    }
  };

  const quickMark = async (rec: CleaningRecord, status: CleaningRecord['status']) => {
    if (!profile || !canInput) return;
    try {
      await updateDoc(doc(db, 'cleaning_records', rec.id), {
        status,
        inspectorName: isStaffRole(profile.role) ? profile.fullName : rec.inspectorName || '',
      });
      notify('Status Kebersihan Diperbarui', `${rec.roomLabel} → ${STATUS_LABELS[status]}`, 'navy');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cleaning_records/${rec.id}`);
    }
  };

  return (
    <div>
      <PageHeader
        title="Kebersihan & Jadwal Piket"
        subtitle="Checklist kebersihan kamar, kamar mandi, koridor, dan lingkungan asrama beserta catatan evaluasi pengurus."
        actions={
          canInput && (
            <button onClick={() => setModalOpen(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Isi Checklist
            </button>
          )
        }
      />

      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : records.length === 0 ? (
        <EmptyState
          title="Belum Ada Catatan Kebersihan"
          description="Ketua kamar dan pengurus dapat mengisi checklist pemeriksaan harian di sini."
        />
      ) : (
        <div className="bg-white border border-[#DFE2E8] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F0E6]/60 border-b border-[#DFE2E8] text-xs font-semibold text-[#243B64]">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Lokasi / Kamar</th>
                  <th className="py-3 px-4">Area</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Petugas & Evaluasi</th>
                  {canInput && <th className="py-3 px-4 text-right">Pembaruan</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-sm">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F5F0E6]/25">
                    <td className="py-3 px-4 text-xs tabular-nums text-[#616773]">{r.date}</td>
                    <td className="py-3 px-4 font-medium text-[#30343B]">{r.roomLabel}</td>
                    <td className="py-3 px-4 text-xs text-[#616773]">{AREA_LABELS[r.area]}</td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        label={STATUS_LABELS[r.status]}
                        tone={
                          r.status === 'selesai'
                            ? 'navy'
                            : r.status === 'perlu_perbaikan'
                              ? 'crimson'
                              : 'ochre'
                        }
                      />
                    </td>
                    <td className="py-3 px-4 text-xs text-[#616773]">
                      {r.picName || '-'}
                      {r.notes && <p className="text-[11px] text-[#30343B] mt-0.5">{r.notes}</p>}
                    </td>
                    {canInput && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex gap-1">
                          {r.status !== 'selesai' && (
                            <button
                              onClick={() => quickMark(r, 'selesai')}
                              className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#E8EDF5] text-[#243B64] hover:bg-[#D5DFEE] cursor-pointer"
                            >
                              Selesai
                            </button>
                          )}
                          {r.status !== 'perlu_perbaikan' && (
                            <button
                              onClick={() => quickMark(r, 'perlu_perbaikan')}
                              className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#FEF3C7] text-[#9A5813] cursor-pointer"
                            >
                              Perlu Perbaikan
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Checklist Kebersihan Baru">
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Pilih Kamar">
            <select
              value={form.roomId}
              onChange={(e) => setForm({ ...form, roomId: e.target.value })}
              className={inputCls}
            >
              <option value="">Area Umum / Isi Manual</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.buildingName || 'Gedung'} · Kamar {r.roomNumber}
                </option>
              ))}
            </select>
          </Field>
          {!form.roomId && (
            <Field label="Nama Lokasi / Area" required>
              <input
                required
                value={form.roomLabelManual}
                onChange={(e) => setForm({ ...form, roomLabelManual: e.target.value })}
                className={inputCls}
                placeholder="Kamar Mandi Lt. 2 / Halaman Depan"
              />
            </Field>
          )}
          <div className="grid grid-cols-3 gap-3">
            <Field label="Tanggal" required>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Area" required>
              <select
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value as CleaningRecord['area'] })}
                className={inputCls}
              >
                {Object.entries(AREA_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status" required>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as CleaningRecord['status'] })}
                className={inputCls}
              >
                <option value="selesai">Selesai</option>
                <option value="belum_selesai">Belum Selesai</option>
                <option value="perlu_perbaikan">Perlu Perbaikan</option>
              </select>
            </Field>
          </div>
          <Field label="Petugas Piket">
            <input
              value={form.picName}
              onChange={(e) => setForm({ ...form, picName: e.target.value })}
              className={inputCls}
              placeholder="Kelompok piket / nama santri"
            />
          </Field>
          <Field label="Catatan Pemeriksaan">
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Checklist
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
