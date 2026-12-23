import { useEffect, useState, type FormEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { Loader2, Pin, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  db,
  firebaseProjectConfig,
  formatFirestoreDate,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import type { Announcement, AuditLog, SystemSetting } from '../../types/simas';
import { btnPrimary, btnSecondary, EmptyState, Field, inputCls, Modal, PageHeader, StatusLabel } from '../ui/Common';
import { useToast } from '../ui/ToastProvider';

export function AnnouncementsView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const canManage = profile ? isStaffRole(profile.role) : false;

  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', targetRole: 'semua', isPinned: false });

  const loadData = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(50))
      );
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'announcements');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !canManage) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'announcements'), {
        title: form.title.trim().slice(0, 180),
        body: form.body.trim().slice(0, 2000),
        targetRole: form.targetRole,
        dormId: '',
        isPinned: form.isPinned,
        authorId: profile.uid,
        authorName: profile.fullName,
        createdAt: serverTimestamp(),
      });
      notify('Pengumuman Diterbitkan', form.title, 'navy');
      setModalOpen(false);
      setForm({ title: '', body: '', targetRole: 'semua', isPinned: false });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'announcements');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canManage) return;
    try {
      await deleteDoc(doc(db, 'announcements', id));
      notify('Pengumuman Dihapus', '', 'gold');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    }
  };

  return (
    <div>
      <PageHeader
        title="Pengumuman Asrama"
        subtitle="Informasi resmi untuk santri, wali, pengurus, dan seluruh penghuni asrama."
        actions={
          canManage && (
            <button onClick={() => setModalOpen(true)} className={btnPrimary}>
              <Plus className="w-4 h-4" /> Buat Pengumuman
            </button>
          )
        }
      />

      {loading ? (
        <div className="h-48 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum Ada Pengumuman"
          description="Pengumuman resmi dari pengurus atau mudir akan tampil di sini."
        />
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <article key={a.id} className="bg-white border border-[#DFE2E8] rounded-xl p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    {a.isPinned && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#947439]">
                        <Pin className="w-3.5 h-3.5" /> Disematkan
                      </span>
                    )}
                    <StatusLabel label={`Target: ${a.targetRole}`} tone="navy" />
                  </div>
                  <h2 className="font-display text-lg font-semibold text-[#243B64]">{a.title}</h2>
                  <p className="text-xs text-[#616773] mt-0.5 tabular-nums">
                    Oleh {a.authorName} · {formatFirestoreDate(a.createdAt)}
                  </p>
                </div>
                {canManage && (
                  <button
                    onClick={() => handleDelete(a.id)}
                    className="p-1.5 text-[#616773] hover:text-[#991B1B] cursor-pointer"
                    aria-label="Hapus pengumuman"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-sm text-[#30343B] mt-3 leading-relaxed whitespace-pre-line">
                {a.body}
              </p>
            </article>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Terbitkan Pengumuman">
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Judul Pengumuman" required>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Target Pembaca" required>
            <select
              value={form.targetRole}
              onChange={(e) => setForm({ ...form, targetRole: e.target.value })}
              className={inputCls}
            >
              <option value="semua">Seluruh Pengguna</option>
              <option value="santri">Santri</option>
              <option value="orang_tua">Orang Tua / Wali</option>
              <option value="pengurus">Pengurus & Ketua Kamar</option>
            </select>
          </Field>
          <Field label="Isi Pengumuman" required>
            <textarea
              required
              rows={4}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              className={inputCls}
            />
          </Field>
          <label className="inline-flex items-center gap-2 text-xs text-[#30343B] cursor-pointer">
            <input
              type="checkbox"
              checked={form.isPinned}
              onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
              className="accent-[#243B64]"
            />
            Sematkan di bagian atas
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Terbitkan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AuditLogsView() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(120))
        );
        setLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'audit_logs');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div>
      <PageHeader
        title="Log Audit Sistem"
        subtitle="Jejak aktivitas administratif yang bersifat permanen (tidak dapat diubah atau dihapus)."
      />
      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : logs.length === 0 ? (
        <EmptyState
          title="Belum Ada Catatan Audit"
          description="Seluruh perubahan penting seperti pembuatan akun, penempatan kamar, dan persetujuan izin akan tercatat otomatis di sini."
        />
      ) : (
        <div className="bg-white border border-[#DFE2E8] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F0E6]/60 border-b border-[#DFE2E8] text-xs font-semibold text-[#243B64]">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Pelaku</th>
                  <th className="py-3 px-4">Aksi</th>
                  <th className="py-3 px-4">Ringkasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-sm">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 text-xs tabular-nums text-[#616773]">
                      {formatFirestoreDate(l.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#243B64]">
                      {l.actorName || l.actorId}
                      <span className="block font-normal text-[#616773]">{l.actorRole}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-[11px] text-[#947439]">{l.action}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#30343B]">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function SettingsView() {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Omit<SystemSetting, 'id' | 'updatedAt'>>({
    institutionName: 'Pesantren SIMAS',
    academicYear: '2026/2027',
    attendanceMorningCutoff: '06:00',
    attendanceNightCutoff: '22:00',
    leaveAutoNotifyParent: true,
    officialContactPhone: '',
  });

  useEffect(() => {
    async function load() {
      try {
        const snap = await getDoc(doc(db, 'system_settings', 'main'));
        if (snap.exists()) {
          const data = snap.data() as SystemSetting;
          setForm({
            institutionName: data.institutionName || 'Pesantren SIMAS',
            academicYear: data.academicYear || '2026/2027',
            attendanceMorningCutoff: data.attendanceMorningCutoff || '06:00',
            attendanceNightCutoff: data.attendanceNightCutoff || '22:00',
            leaveAutoNotifyParent: data.leaveAutoNotifyParent ?? true,
            officialContactPhone: data.officialContactPhone || '',
          });
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'system_settings', 'main'), {
        ...form,
        updatedAt: serverTimestamp(),
      });
      notify('Pengaturan Disimpan', 'Konfigurasi operasional telah diperbarui di Firestore.', 'navy');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'system_settings/main');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Pengaturan Sistem"
        subtitle="Konfigurasi identitas pesantren, batas waktu absensi, dan ringkasan koneksi Firebase."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white border border-[#DFE2E8] rounded-xl p-6 space-y-4"
        >
          {loading ? (
            <div className="h-40 animate-pulse bg-[#F2F3F5] rounded-lg" />
          ) : (
            <>
              <Field label="Nama Institusi / Pesantren" required>
                <input
                  required
                  value={form.institutionName}
                  onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Tahun Ajaran Aktif" required>
                  <input
                    required
                    value={form.academicYear}
                    onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Nomor Kontak Resmi Asrama">
                  <input
                    value={form.officialContactPhone}
                    onChange={(e) => setForm({ ...form, officialContactPhone: e.target.value })}
                    className={inputCls}
                    placeholder="08xxxxxxxxxx"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Batas Waktu Absensi Pagi">
                  <input
                    type="time"
                    value={form.attendanceMorningCutoff}
                    onChange={(e) => setForm({ ...form, attendanceMorningCutoff: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Batas Waktu Absensi Malam">
                  <input
                    type="time"
                    value={form.attendanceNightCutoff}
                    onChange={(e) => setForm({ ...form, attendanceNightCutoff: e.target.value })}
                    className={inputCls}
                  />
                </Field>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#30343B] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!form.leaveAutoNotifyParent}
                  onChange={(e) => setForm({ ...form, leaveAutoNotifyParent: e.target.checked })}
                  className="accent-[#243B64]"
                />
                Minta konfirmasi orang tua / wali pada pengajuan izin pulang
              </label>
              <div className="pt-4 border-t border-[#DFE2E8] flex justify-end">
                <button type="submit" disabled={saving} className={btnPrimary}>
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Pengaturan
                </button>
              </div>
            </>
          )}
        </form>

        <section className="lg:col-span-5 bg-white border border-[#DFE2E8] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-[#243B64]">
            Konfigurasi Firebase Proyek
          </h2>
          <dl className="text-xs space-y-2.5 text-[#30343B]">
            <div>
              <dt className="text-[#616773]">Project ID</dt>
              <dd className="font-mono font-medium mt-0.5">{firebaseProjectConfig.projectId}</dd>
            </div>
            <div>
              <dt className="text-[#616773]">Auth Domain</dt>
              <dd className="font-mono font-medium mt-0.5">{firebaseProjectConfig.authDomain}</dd>
            </div>
            <div>
              <dt className="text-[#616773]">Firestore Database ID</dt>
              <dd className="font-mono font-medium mt-0.5 break-all">
                {firebaseProjectConfig.firestoreDatabaseId}
              </dd>
            </div>
            <div>
              <dt className="text-[#616773]">Metode Autentikasi</dt>
              <dd className="font-medium mt-0.5">Email/Password (Google Sign-In dinonaktifkan)</dd>
            </div>
          </dl>
          <div className="p-3.5 rounded-lg bg-[#F5F0E6] border border-[#DFD4BC] text-xs text-[#30343B] leading-relaxed">
            Pastikan provider <strong>Email/Password</strong> sudah aktif dan provider{' '}
            <strong>Google</strong> dinonaktifkan pada Firebase Console → Authentication → Sign-in
            method.
          </div>
        </section>
      </div>
    </div>
  );
}
