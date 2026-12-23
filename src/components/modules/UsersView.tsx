import { useEffect, useState, type FormEvent } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { KeyRound, Loader2, Pencil, Plus, Search, UserCheck, UserX } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  auth,
  db,
  formatFirestoreDate,
  getFriendlyAuthError,
  getSecondaryAuth,
  handleFirestoreError,
  OperationType,
  recordAuditLog,
} from '../../lib/firebase';
import {
  ROLE_LABELS,
  type Dormitory,
  type Room,
  type Student,
  type UserAccount,
  type UserRole,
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

const ALL_ROLES: UserRole[] = [
  'super_admin',
  'mudir',
  'pengurus',
  'ketua_kamar',
  'santri',
  'orang_tua',
];

export function UsersView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const isSuperAdmin = profile?.role === 'super_admin';

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [dorms, setDorms] = useState<Dormitory[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserAccount | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'pengurus' as UserRole,
    phone: '',
    assignedDormId: '',
    assignedRoomId: '',
    linkedStudentIds: [] as string[],
    isActive: true,
    mustChangePassword: true,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [uSnap, dSnap, rSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'dormitories'), limit(50))),
        getDocs(query(collection(db, 'rooms'), limit(150))),
        getDocs(query(collection(db, 'students'), limit(200))),
      ]);
      setUsers(uSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserAccount, 'id'>) })));
      setDorms(dSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Dormitory, 'id'>) })));
      setRooms(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Room, 'id'>) })));
      setStudents(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    const matchSearch =
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      ROLE_LABELS[u.role].toLowerCase().includes(q);
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || !profile) return;
    if (form.password.length < 6) {
      notify('Password Terlalu Pendek', 'Minimal 6 karakter.', 'error');
      return;
    }

    setSubmitting(true);
    const secondaryAuth = getSecondaryAuth();
    try {
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        form.email.trim(),
        form.password
      );
      const newUid = cred.user.uid;
      await signOut(secondaryAuth);

      const payload = {
        uid: newUid,
        email: form.email.trim(),
        fullName: form.fullName.trim().slice(0, 120),
        role: form.role,
        isActive: form.isActive,
        mustChangePassword: form.mustChangePassword,
        phone: form.phone.trim().slice(0, 32),
        assignedDormId: form.assignedDormId,
        assignedRoomId: form.assignedRoomId,
        linkedStudentIds: form.linkedStudentIds.slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'users', newUid), payload);
      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: 'CREATE_USER',
        targetType: 'users',
        targetId: newUid,
        summary: `Membuat akun ${ROLE_LABELS[form.role]} untuk ${form.email.trim()}`,
      });

      notify('Akun Berhasil Dibuat', `${form.fullName} kini dapat login via Email/Password.`, 'navy');
      setCreateOpen(false);
      setForm({
        fullName: '',
        email: '',
        password: '',
        role: 'pengurus',
        phone: '',
        assignedDormId: '',
        assignedRoomId: '',
        linkedStudentIds: [],
        isActive: true,
        mustChangePassword: true,
      });
      await loadData();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      notify('Gagal Membuat Akun', code ? getFriendlyAuthError(code) : String(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget || !isSuperAdmin || !profile) return;
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'users', editTarget.id), {
        fullName: form.fullName.trim().slice(0, 120),
        role: form.role,
        phone: form.phone.trim().slice(0, 32),
        assignedDormId: form.assignedDormId,
        assignedRoomId: form.assignedRoomId,
        linkedStudentIds: form.linkedStudentIds.slice(0, 10),
        isActive: form.isActive,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: 'UPDATE_USER',
        targetType: 'users',
        targetId: editTarget.id,
        summary: `Memperbarui profil & role akun ${editTarget.email} menjadi ${ROLE_LABELS[form.role]}`,
      });
      notify('Akun Diperbarui', `Perubahan untuk ${form.fullName} telah disimpan.`, 'navy');
      setEditTarget(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${editTarget.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (u: UserAccount) => {
    if (!isSuperAdmin || !profile) return;
    if (u.uid === profile.uid) {
      notify('Tidak Diizinkan', 'Anda tidak dapat menonaktifkan akun Anda sendiri.', 'error');
      return;
    }
    try {
      await updateDoc(doc(db, 'users', u.id), {
        isActive: !u.isActive,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: u.isActive ? 'DISABLE_USER' : 'ENABLE_USER',
        targetType: 'users',
        targetId: u.id,
        summary: `${u.isActive ? 'Menonaktifkan' : 'Mengaktifkan'} akun ${u.email}`,
      });
      notify(
        u.isActive ? 'Akun Dinonaktifkan' : 'Akun Diaktifkan',
        u.email,
        u.isActive ? 'gold' : 'navy'
      );
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.id}`);
    }
  };

  const triggerResetEmail = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email);
      notify('Email Reset Terkirim', `Tautan reset dikirim ke ${email}.`, 'gold');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      notify('Gagal Mengirim Reset', getFriendlyAuthError(code), 'error');
    }
  };

  const openEdit = (u: UserAccount) => {
    setEditTarget(u);
    setForm({
      fullName: u.fullName,
      email: u.email,
      password: '',
      role: u.role,
      phone: u.phone || '',
      assignedDormId: u.assignedDormId || '',
      assignedRoomId: u.assignedRoomId || '',
      linkedStudentIds: u.linkedStudentIds || [],
      isActive: u.isActive,
      mustChangePassword: !!u.mustChangePassword,
    });
  };

  const toggleLinkedStudent = (studentId: string) => {
    setForm((prev) => ({
      ...prev,
      linkedStudentIds: prev.linkedStudentIds.includes(studentId)
        ? prev.linkedStudentIds.filter((id) => id !== studentId)
        : prev.linkedStudentIds.length < 10
          ? [...prev.linkedStudentIds, studentId]
          : prev.linkedStudentIds,
    }));
  };

  return (
    <div>
      <PageHeader
        title="Manajemen Akun Pengguna"
        subtitle="Buat akun Email/Password terpisah untuk 6 peran SIMAS, atur unit tanggung jawab, relasi orang tua–santri, dan status aktivasi."
        actions={
          isSuperAdmin && (
            <button
              onClick={() => {
                setForm({
                  fullName: '',
                  email: '',
                  password: '',
                  role: 'pengurus',
                  phone: '',
                  assignedDormId: '',
                  assignedRoomId: '',
                  linkedStudentIds: [],
                  isActive: true,
                  mustChangePassword: true,
                });
                setCreateOpen(true);
              }}
              className={btnPrimary}
            >
              <Plus className="w-4 h-4" />
              Buat Akun Baru
            </button>
          )
        }
      />

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-[#DFE2E8] rounded-xl p-4 mb-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#616773] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, email, atau peran..."
            className={`${inputCls} pl-10`}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setRoleFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              roleFilter === 'all'
                ? 'bg-[#243B64] text-white'
                : 'bg-[#F2F3F5] text-[#616773] hover:text-[#243B64]'
            }`}
          >
            Semua
          </button>
          {ALL_ROLES.map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                roleFilter === r
                  ? 'bg-[#243B64] text-white'
                  : 'bg-[#F2F3F5] text-[#616773] hover:text-[#243B64]'
              }`}
            >
              {ROLE_LABELS[r].split(' /')[0]}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum Ada Akun yang Cocok"
          description="Tambahkan akun baru menggunakan tombol Buat Akun Baru atau ubah kata kunci pencarian."
        />
      ) : (
        <div className="bg-white border border-[#DFE2E8] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F0E6]/60 border-b border-[#DFE2E8] text-xs font-semibold text-[#243B64]">
                  <th className="py-3 px-4">Nama Lengkap</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Login Terakhir</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-sm">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F5F0E6]/25 transition-colors">
                    <td className="py-3 px-4 font-medium text-[#30343B]">
                      {u.fullName}
                      {u.phone && <p className="text-[11px] font-normal text-[#616773]">{u.phone}</p>}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#616773]">{u.email}</td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        label={ROLE_LABELS[u.role]}
                        tone={u.role === 'super_admin' || u.role === 'mudir' ? 'navy' : 'gold'}
                      />
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        label={u.isActive ? 'Aktif' : 'Nonaktif'}
                        tone={u.isActive ? 'navy' : 'crimson'}
                      />
                    </td>
                    <td className="py-3 px-4 text-xs text-[#616773] tabular-nums">
                      {formatFirestoreDate(u.lastLoginAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isSuperAdmin && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEdit(u)}
                            className="p-1.5 rounded-lg text-[#243B64] hover:bg-[#E8EDF5] cursor-pointer"
                            title="Edit akun & role"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => triggerResetEmail(u.email)}
                            className="p-1.5 rounded-lg text-[#947439] hover:bg-[#F5F0E6] cursor-pointer"
                            title="Kirim email reset password"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => toggleActive(u)}
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              u.isActive
                                ? 'text-[#991B1B] hover:bg-[#FEE2E2]'
                                : 'text-[#243B64] hover:bg-[#E8EDF5]'
                            }`}
                            title={u.isActive ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                          >
                            {u.isActive ? (
                              <UserX className="w-4 h-4" />
                            ) : (
                              <UserCheck className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={createOpen || !!editTarget}
        onClose={() => {
          setCreateOpen(false);
          setEditTarget(null);
        }}
        title={editTarget ? 'Edit Profil & Hak Akses' : 'Provisioning Akun Baru'}
        subtitle={
          editTarget
            ? `Perbarui data dan penugasan untuk ${editTarget.email}`
            : 'Akun dibuat langsung di Firebase Authentication Email/Password tanpa mengeluarkan sesi Super Admin Anda.'
        }
        maxWidth="max-w-2xl"
      >
        <form onSubmit={editTarget ? handleUpdateUser : handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Nama Lengkap" required>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className={inputCls}
                placeholder="Ustadz Hasan Al-Banna"
              />
            </Field>
            <Field label="Nomor Telepon">
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputCls}
                placeholder="0812xxxxxxxx"
              />
            </Field>
          </div>

          {!editTarget && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Alamat Email" required>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={inputCls}
                  placeholder="pengurus@pesantren.id"
                />
              </Field>
              <Field label="Password Sementara" required hint="Wajib diganti saat login pertama.">
                <input
                  type="text"
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className={inputCls}
                  placeholder="Minimal 6 karakter"
                />
              </Field>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Role Pengguna" required>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className={inputCls}
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Asrama Binaan">
              <select
                value={form.assignedDormId}
                onChange={(e) => setForm({ ...form, assignedDormId: e.target.value })}
                className={inputCls}
              >
                <option value="">Tidak dibatasi</option>
                {dorms.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Kamar Binaan (Ketua Kamar)">
              <select
                value={form.assignedRoomId}
                onChange={(e) => setForm({ ...form, assignedRoomId: e.target.value })}
                className={inputCls}
              >
                <option value="">Tidak ada</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.buildingName || 'Gedung'} - Kamar {r.roomNumber}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {form.role === 'orang_tua' && (
            <Field
              label="Tautkan Putra/Putri (Maks. 10 Santri)"
              hint="Satu akun orang tua dapat memantau beberapa santri."
            >
              <div className="max-h-40 overflow-y-auto border border-[#DFE2E8] rounded-lg p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-[#F2F3F5]/40">
                {students.length === 0 ? (
                  <p className="text-xs text-[#616773] p-2">Belum ada data santri.</p>
                ) : (
                  students.map((st) => (
                    <label
                      key={st.id}
                      className="flex items-center gap-2 text-xs text-[#30343B] p-1.5 rounded hover:bg-white cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={form.linkedStudentIds.includes(st.id)}
                        onChange={() => toggleLinkedStudent(st.id)}
                        className="accent-[#243B64]"
                      />
                      <span className="truncate">
                        {st.fullName} ({st.nis})
                      </span>
                    </label>
                  ))
                )}
              </div>
            </Field>
          )}

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[#30343B] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="accent-[#243B64]"
              />
              Akun Aktif
            </label>
            {!editTarget && (
              <label className="inline-flex items-center gap-2 text-xs text-[#30343B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.mustChangePassword}
                  onChange={(e) => setForm({ ...form, mustChangePassword: e.target.checked })}
                  className="accent-[#243B64]"
                />
                Wajib ganti password saat login pertama
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-[#DFE2E8]">
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setEditTarget(null);
              }}
              className={btnSecondary}
            >
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {editTarget ? 'Simpan Perubahan' : 'Buat Akun'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
