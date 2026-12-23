import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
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
import { Archive, Download, Loader2, Pencil, Plus, Search, Upload } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exportUtils';
import {
  db,
  handleFirestoreError,
  OperationType,
  recordAuditLog,
} from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import type { Student } from '../../types/simas';
import {
  btnPrimary,
  btnSecondary,
  ConfirmDialog,
  EmptyState,
  Field,
  inputCls,
  Modal,
  PageHeader,
  StatusLabel,
} from '../ui/Common';
import { useToast } from '../ui/ToastProvider';

export function StudentsView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const role = profile?.role || 'santri';
  const canManage = isStaffRole(role);

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Student | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    nis: '',
    fullName: '',
    gender: 'putra' as 'putra' | 'putri',
    birthPlaceDate: '',
    className: '',
    entryYear: new Date().getFullYear(),
    parentName: '',
    parentPhone: '',
    emergencyContact: '',
    status: 'aktif' as Student['status'],
  });

  const loadStudents = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      let q;
      if (isStaffRole(role)) {
        q = query(collection(db, 'students'), orderBy('fullName', 'asc'), limit(300));
      } else if (role === 'ketua_kamar' && profile.assignedRoomId) {
        q = query(
          collection(db, 'students'),
          where('roomId', '==', profile.assignedRoomId),
          limit(60)
        );
      } else if (role === 'orang_tua' && (profile.linkedStudentIds?.length || 0) > 0) {
        q = query(
          collection(db, 'students'),
          where('__name__', 'in', (profile.linkedStudentIds || []).slice(0, 10)),
          limit(10)
        );
      } else {
        setStudents([]);
        setLoading(false);
        return;
      }

      const snap = await getDocs(q);
      setStudents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'students');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, role]);

  const filtered = students.filter((s) => {
    const q = search.toLowerCase();
    const matchSearch =
      s.fullName.toLowerCase().includes(q) ||
      s.nis.toLowerCase().includes(q) ||
      (s.className || '').toLowerCase().includes(q) ||
      (s.parentName || '').toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || s.status === statusFilter;
    const matchGender = genderFilter === 'all' || s.gender === genderFilter;
    return matchSearch && matchStatus && matchGender;
  });

  const openAdd = () => {
    setEditing(null);
    setForm({
      nis: '',
      fullName: '',
      gender: 'putra',
      birthPlaceDate: '',
      className: '',
      entryYear: new Date().getFullYear(),
      parentName: '',
      parentPhone: '',
      emergencyContact: '',
      status: 'aktif',
    });
    setModalOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    setForm({
      nis: s.nis,
      fullName: s.fullName,
      gender: s.gender,
      birthPlaceDate: s.birthPlaceDate || '',
      className: s.className,
      entryYear: s.entryYear,
      parentName: s.parentName || '',
      parentPhone: s.parentPhone || '',
      emergencyContact: s.emergencyContact || '',
      status: s.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !canManage) return;
    setSubmitting(true);
    try {
      const payload = {
        nis: form.nis.trim().slice(0, 40),
        fullName: form.fullName.trim().slice(0, 120),
        gender: form.gender,
        birthPlaceDate: form.birthPlaceDate.trim().slice(0, 120),
        className: form.className.trim().slice(0, 60),
        entryYear: Number(form.entryYear),
        parentName: form.parentName.trim().slice(0, 120),
        parentPhone: form.parentPhone.trim().slice(0, 32),
        emergencyContact: form.emergencyContact.trim().slice(0, 64),
        status: form.status,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        await updateDoc(doc(db, 'students', editing.id), payload);
        await recordAuditLog({
          actorId: profile.uid,
          actorName: profile.fullName,
          actorRole: profile.role,
          action: 'UPDATE_STUDENT',
          targetType: 'students',
          targetId: editing.id,
          summary: `Memperbarui data santri ${payload.fullName} (NIS ${payload.nis})`,
        });
        notify('Data Santri Diperbarui', payload.fullName, 'navy');
      } else {
        const ref = await addDoc(collection(db, 'students'), {
          ...payload,
          dormId: '',
          dormName: '',
          roomId: '',
          roomLabel: '',
          bedId: '',
          bedCode: '',
          userId: '',
          createdAt: serverTimestamp(),
        });
        await recordAuditLog({
          actorId: profile.uid,
          actorName: profile.fullName,
          actorRole: profile.role,
          action: 'CREATE_STUDENT',
          targetType: 'students',
          targetId: ref.id,
          summary: `Menambahkan santri baru ${payload.fullName} (NIS ${payload.nis})`,
        });
        notify('Santri Ditambahkan', payload.fullName, 'navy');
      }
      setModalOpen(false);
      await loadStudents();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'students');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget || !profile) return;
    try {
      await updateDoc(doc(db, 'students', archiveTarget.id), {
        status: 'arsip',
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: 'ARCHIVE_STUDENT',
        targetType: 'students',
        targetId: archiveTarget.id,
        summary: `Mengarsipkan santri ${archiveTarget.fullName}`,
      });
      notify('Santri Diarsipkan', archiveTarget.fullName, 'gold');
      setArchiveTarget(null);
      await loadStudents();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `students/${archiveTarget.id}`);
    }
  };

  const handleImportCSV = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile || !canManage) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      notify('File CSV Kosong', 'Sertakan baris header dan minimal satu baris data santri.', 'error');
      return;
    }

    let imported = 0;
    for (const line of lines.slice(1, 51)) {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const [nis, fullName, genderRaw, className, entryYearRaw, parentName, parentPhone] = cols;
      if (!nis || !fullName || !className) continue;
      await addDoc(collection(db, 'students'), {
        nis: nis.slice(0, 40),
        fullName: fullName.slice(0, 120),
        gender: genderRaw?.toLowerCase() === 'putri' ? 'putri' : 'putra',
        className: className.slice(0, 60),
        entryYear: Number(entryYearRaw) || new Date().getFullYear(),
        parentName: (parentName || '').slice(0, 120),
        parentPhone: (parentPhone || '').slice(0, 32),
        emergencyContact: '',
        birthPlaceDate: '',
        dormId: '',
        dormName: '',
        roomId: '',
        roomLabel: '',
        bedId: '',
        bedCode: '',
        userId: '',
        status: 'aktif',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      imported++;
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
    notify('Impor CSV Selesai', `${imported} data santri berhasil disimpan ke Firestore.`, 'navy');
    await loadStudents();
  };

  const headers = ['NIS', 'Nama Lengkap', 'Putra/Putri', 'Kelas', 'Angkatan', 'Asrama', 'Kamar', 'Wali', 'Status'];
  const exportRows = filtered.map((s) => [
    s.nis,
    s.fullName,
    s.gender === 'putra' ? 'Putra' : 'Putri',
    s.className,
    s.entryYear,
    s.dormName || '-',
    s.roomLabel || '-',
    s.parentName || '-',
    s.status,
  ]);

  return (
    <div>
      <PageHeader
        title="Manajemen Data Santri"
        subtitle="Kelola data induk santri, penempatan kamar, status aktif/izin/arsip, serta impor/ekspor CSV, Excel, dan PDF."
        actions={
          <>
            {canManage && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  onChange={handleImportCSV}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className={btnSecondary}
                  title="Format CSV: nis,fullName,gender,className,entryYear,parentName,parentPhone"
                >
                  <Upload className="w-4 h-4" />
                  Impor CSV
                </button>
                <button onClick={openAdd} className={btnPrimary}>
                  <Plus className="w-4 h-4" />
                  Tambah Santri
                </button>
              </>
            )}
          </>
        }
      />

      <div className="bg-white border border-[#DFE2E8] rounded-xl p-4 mb-5 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#616773] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari NIS, nama, kelas, atau wali..."
              className={`${inputCls} pl-10`}
            />
          </div>
          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className={`${inputCls} sm:w-36`}
          >
            <option value="all">Semua Unit</option>
            <option value="putra">Putra</option>
            <option value="putri">Putri</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${inputCls} sm:w-36`}
          >
            <option value="all">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="izin">Izin</option>
            <option value="sakit">Sakit</option>
            <option value="arsip">Arsip</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => exportToCSV('data-santri-simas', headers, exportRows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#DFE2E8] text-[#243B64] hover:bg-[#F5F0E6] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            onClick={() => exportToExcel('data-santri-simas', 'Data Santri', headers, exportRows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#DFE2E8] text-[#243B64] hover:bg-[#F5F0E6] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            onClick={() =>
              exportToPDF(
                'data-santri-simas',
                'Laporan Data Santri Asrama',
                `Diekspor pada ${new Date().toLocaleDateString('id-ID')}`,
                headers,
                exportRows
              )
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
          title="Data Santri Belum Tersedia"
          description="Tambahkan santri satu per satu atau unggah file CSV dengan kolom: nis, fullName, gender, className, entryYear, parentName, parentPhone."
          action={
            canManage ? (
              <button onClick={openAdd} className={btnPrimary}>
                <Plus className="w-4 h-4" /> Tambah Santri Pertama
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white border border-[#DFE2E8] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F0E6]/60 border-b border-[#DFE2E8] text-xs font-semibold text-[#243B64]">
                  <th className="py-3 px-4">NIS</th>
                  <th className="py-3 px-4">Nama Santri</th>
                  <th className="py-3 px-4">Kelas / Angkatan</th>
                  <th className="py-3 px-4">Asrama & Kamar</th>
                  <th className="py-3 px-4">Orang Tua / Wali</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-sm">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5F0E6]/25 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#243B64] tabular-nums">
                      {s.nis}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#30343B]">
                      {s.fullName}
                      <p className="text-[11px] font-normal text-[#616773] capitalize">{s.gender}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#616773] tabular-nums">
                      {s.className} · {s.entryYear}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#30343B]">
                      {s.dormName || 'Belum ditempatkan'}
                      {s.roomLabel && (
                        <p className="text-[11px] text-[#616773]">
                          {s.roomLabel} {s.bedCode ? `· Kasur ${s.bedCode}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#30343B]">
                      {s.parentName || '-'}
                      {s.parentPhone && (
                        <p className="text-[11px] text-[#616773] tabular-nums">{s.parentPhone}</p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        label={s.status.toUpperCase()}
                        tone={
                          s.status === 'aktif'
                            ? 'navy'
                            : s.status === 'izin'
                              ? 'gold'
                              : s.status === 'sakit'
                                ? 'ochre'
                                : 'muted'
                        }
                      />
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEdit(s)}
                            className="p-1.5 rounded-lg text-[#243B64] hover:bg-[#E8EDF5] cursor-pointer"
                            title="Edit santri"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {s.status !== 'arsip' && (
                            <button
                              onClick={() => setArchiveTarget(s)}
                              className="p-1.5 rounded-lg text-[#947439] hover:bg-[#F5F0E6] cursor-pointer"
                              title="Arsipkan santri"
                            >
                              <Archive className="w-4 h-4" />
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Data Santri' : 'Tambah Data Santri'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="NIS (Nomor Induk Santri)" required>
              <input
                type="text"
                required
                value={form.nis}
                onChange={(e) => setForm({ ...form, nis: e.target.value })}
                className={inputCls}
                placeholder="2026.001"
              />
            </Field>
            <Field label="Nama Lengkap" required>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className={inputCls}
                placeholder="Zaid bin Haritsah"
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Jenis Kelamin / Unit" required>
              <select
                value={form.gender}
                onChange={(e) =>
                  setForm({ ...form, gender: e.target.value as 'putra' | 'putri' })
                }
                className={inputCls}
              >
                <option value="putra">Putra</option>
                <option value="putri">Putri</option>
              </select>
            </Field>
            <Field label="Kelas" required>
              <input
                type="text"
                required
                value={form.className}
                onChange={(e) => setForm({ ...form, className: e.target.value })}
                className={inputCls}
                placeholder="X IPA / Ulya 1"
              />
            </Field>
            <Field label="Tahun Masuk" required>
              <input
                type="number"
                required
                min={1990}
                max={2100}
                value={form.entryYear}
                onChange={(e) => setForm({ ...form, entryYear: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Tempat, Tanggal Lahir">
              <input
                type="text"
                value={form.birthPlaceDate}
                onChange={(e) => setForm({ ...form, birthPlaceDate: e.target.value })}
                className={inputCls}
                placeholder="Bandung, 12 Mei 2010"
              />
            </Field>
            <Field label="Status Santri">
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Student['status'] })}
                className={inputCls}
              >
                <option value="aktif">Aktif</option>
                <option value="izin">Sedang Izin</option>
                <option value="sakit">Sakit</option>
                <option value="arsip">Arsip</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Nama Orang Tua / Wali">
              <input
                type="text"
                value={form.parentName}
                onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Kontak Orang Tua">
              <input
                type="text"
                value={form.parentPhone}
                onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                className={inputCls}
                placeholder="0812xxxxxxxx"
              />
            </Field>
            <Field label="Kontak Darurat">
              <input
                type="text"
                value={form.emergencyContact}
                onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Simpan Data
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!archiveTarget}
        title="Arsipkan Data Santri"
        message={`Santri "${archiveTarget?.fullName}" akan dipindahkan ke status arsip dan riwayat aktivitas tetap tersimpan. Lanjutkan?`}
        confirmLabel="Arsipkan"
        onConfirm={handleArchive}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
}
