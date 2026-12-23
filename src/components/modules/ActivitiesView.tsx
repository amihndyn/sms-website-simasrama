import { useEffect, useState, type FormEvent } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp } from 'firebase/firestore';
import { Clock, Loader2, MapPin, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import type { ActivitySchedule, Dormitory } from '../../types/simas';
import { btnPrimary, btnSecondary, EmptyState, Field, inputCls, Modal, PageHeader, StatusLabel } from '../ui/Common';
import { useToast } from '../ui/ToastProvider';

const CAT_LABELS: Record<ActivitySchedule['category'], string> = {
  pagi: 'Kegiatan Pagi',
  salat: 'Salat Berjamaah',
  tilawah: 'Tilawah Al-Quran',
  belajar: 'Belajar / Mutholaah',
  kebersihan: 'Kebersihan',
  makan: 'Waktu Makan',
  malam: 'Kegiatan Malam',
  istirahat: 'Istirahat',
};

export function ActivitiesView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const canManage = profile ? isStaffRole(profile.role) : false;

  const [items, setItems] = useState<ActivitySchedule[]>([]);
  const [dorms, setDorms] = useState<Dormitory[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'salat' as ActivitySchedule['category'],
    dormId: '',
    dayPattern: 'Setiap Hari',
    startTime: '04:30',
    endTime: '05:30',
    location: 'Masjid Utama',
    picName: '',
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [sSnap, dSnap] = await Promise.all([
        getDocs(query(collection(db, 'activity_schedules'), limit(100))),
        getDocs(query(collection(db, 'dormitories'), limit(50))),
      ]);
      const list = sSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivitySchedule, 'id'>) }))
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      setItems(list);
      setDorms(dSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Dormitory, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'activity_schedules');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSubmitting(true);
    try {
      const dorm = dorms.find((d) => d.id === form.dormId);
      await addDoc(collection(db, 'activity_schedules'), {
        title: form.title.trim().slice(0, 160),
        category: form.category,
        dormId: form.dormId,
        dormLabel: dorm?.name || 'Seluruh Asrama',
        dayPattern: form.dayPattern.trim().slice(0, 80),
        startTime: form.startTime,
        endTime: form.endTime,
        location: form.location.trim().slice(0, 120),
        picName: form.picName.trim().slice(0, 120),
        notes: form.notes.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });
      notify('Jadwal Ditambahkan', form.title, 'navy');
      setModalOpen(false);
      setForm({ ...form, title: '', notes: '' });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'activity_schedules');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item: ActivitySchedule) => {
    if (profile?.role !== 'super_admin') return;
    try {
      await deleteDoc(doc(db, 'activity_schedules', item.id));
      notify('Jadwal Dihapus', item.title, 'gold');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `activity_schedules/${item.id}`);
    }
  };

  return (
    <div>
      <PageHeader
        title="Jadwal & Kegiatan Asrama"
        subtitle="Kalender kegiatan harian, salat berjamaah, tilawah, belajar, kebersihan, makan, dan jam istirahat."
        actions={
          canManage && (
            <button onClick={() => setModalOpen(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Tambah Jadwal
            </button>
          )
        }
      />

      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum Ada Jadwal Kegiatan"
          description="Pengurus atau admin dapat menambahkan agenda harian, mingguan, dan bulanan asrama di sini."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div key={item.id} className="bg-white border border-[#DFE2E8] rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <StatusLabel
                    label={CAT_LABELS[item.category]}
                    tone={item.category === 'salat' || item.category === 'tilawah' ? 'gold' : 'navy'}
                  />
                  {profile?.role === 'super_admin' && (
                    <button
                      onClick={() => handleDelete(item)}
                      className="text-[#616773] hover:text-[#991B1B] cursor-pointer"
                      aria-label="Hapus jadwal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <h3 className="font-display text-base font-semibold text-[#243B64]">{item.title}</h3>
                <p className="text-xs text-[#616773] mt-1">{item.dayPattern} · {item.dormLabel || 'Seluruh Asrama'}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#F2F3F5] flex flex-col gap-1 text-xs text-[#30343B]">
                <span className="inline-flex items-center gap-1.5 tabular-nums font-medium text-[#243B64]">
                  <Clock className="w-3.5 h-3.5 text-[#947439]" />
                  {item.startTime} – {item.endTime}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#616773]">
                  <MapPin className="w-3.5 h-3.5" />
                  {item.location || '-'} {item.picName ? `· PIC: ${item.picName}` : ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Jadwal Kegiatan">
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Nama Kegiatan" required>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputCls}
              placeholder="Sholat Subuh Berjamaah & Kultum"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kategori" required>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as ActivitySchedule['category'] })
                }
                className={inputCls}
              >
                {Object.entries(CAT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Unit Asrama">
              <select
                value={form.dormId}
                onChange={(e) => setForm({ ...form, dormId: e.target.value })}
                className={inputCls}
              >
                <option value="">Seluruh Asrama</option>
                {dorms.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Pola Hari" required>
              <input
                required
                value={form.dayPattern}
                onChange={(e) => setForm({ ...form, dayPattern: e.target.value })}
                className={inputCls}
                placeholder="Setiap Hari / Jumat"
              />
            </Field>
            <Field label="Mulai" required>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Selesai" required>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Lokasi">
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Penanggung Jawab">
              <input
                value={form.picName}
                onChange={(e) => setForm({ ...form, picName: e.target.value })}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Jadwal
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
