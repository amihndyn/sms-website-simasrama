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
  writeBatch,
} from 'firebase/firestore';
import { BedDouble, Building2, History, Loader2, Plus, UserPlus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  db,
  handleFirestoreError,
  OperationType,
  recordAuditLog,
} from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import type {
  Bed,
  Building,
  Dormitory,
  Room,
  RoomAssignment,
  Student,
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

export function DormsView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const isAdmin = profile?.role === 'super_admin';
  const canPlace = profile ? isStaffRole(profile.role) : false;

  const [tab, setTab] = useState<'denah' | 'riwayat'>('denah');
  const [loading, setLoading] = useState(true);
  const [dorms, setDorms] = useState<Dormitory[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [assignments, setAssignments] = useState<RoomAssignment[]>([]);

  const [selectedDormId, setSelectedDormId] = useState<string>('all');
  const [dormModal, setDormModal] = useState(false);
  const [buildingModal, setBuildingModal] = useState(false);
  const [roomModal, setRoomModal] = useState(false);
  const [placeModal, setPlaceModal] = useState<{ room: Room; bed: Bed } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [dormForm, setDormForm] = useState({
    code: '',
    name: '',
    gender: 'putra' as 'putra' | 'putri',
    mudirName: '',
    capacity: 100,
    description: '',
  });
  const [buildingForm, setBuildingForm] = useState({
    dormId: '',
    code: '',
    name: '',
    floorsCount: 2,
  });
  const [roomForm, setRoomForm] = useState({
    buildingId: '',
    floorNumber: 1,
    roomNumber: '',
    capacity: 8,
    wardenName: '',
    leaderName: '',
  });
  const [placeForm, setPlaceForm] = useState({
    studentId: '',
    startDate: new Date().toISOString().slice(0, 10),
    reason: 'Penempatan awal',
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dSnap, bSnap, rSnap, bedSnap] = await Promise.all([
        getDocs(query(collection(db, 'dormitories'), limit(50))),
        getDocs(query(collection(db, 'buildings'), limit(100))),
        getDocs(query(collection(db, 'rooms'), limit(150))),
        getDocs(query(collection(db, 'beds'), limit(400))),
      ]);
      setDorms(dSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Dormitory, 'id'>) })));
      setBuildings(bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Building, 'id'>) })));
      setRooms(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Room, 'id'>) })));
      setBeds(bedSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Bed, 'id'>) })));

      if (canPlace) {
        const [sSnap, aSnap] = await Promise.all([
          getDocs(query(collection(db, 'students'), limit(250))),
          getDocs(query(collection(db, 'room_assignments'), orderBy('createdAt', 'desc'), limit(100))),
        ]);
        setStudents(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
        setAssignments(
          aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoomAssignment, 'id'>) }))
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'dormitories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPlace]);

  const handleAddDorm = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !isAdmin) return;
    setSubmitting(true);
    try {
      const ref = await addDoc(collection(db, 'dormitories'), {
        code: dormForm.code.trim().slice(0, 32),
        name: dormForm.name.trim().slice(0, 120),
        gender: dormForm.gender,
        mudirName: dormForm.mudirName.trim().slice(0, 120),
        capacity: Number(dormForm.capacity),
        description: dormForm.description.trim().slice(0, 400),
        createdAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: 'CREATE_DORM',
        targetType: 'dormitories',
        targetId: ref.id,
        summary: `Menambahkan kompleks asrama ${dormForm.name}`,
      });
      notify('Asrama Ditambahkan', dormForm.name, 'navy');
      setDormModal(false);
      setDormForm({ code: '', name: '', gender: 'putra', mudirName: '', capacity: 100, description: '' });
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'dormitories');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddBuilding = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !isAdmin || !buildingForm.dormId) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'buildings'), {
        dormId: buildingForm.dormId,
        code: buildingForm.code.trim().slice(0, 32),
        name: buildingForm.name.trim().slice(0, 120),
        floorsCount: Number(buildingForm.floorsCount),
        createdAt: serverTimestamp(),
      });
      notify('Gedung Ditambahkan', buildingForm.name, 'navy');
      setBuildingModal(false);
      setBuildingForm({ dormId: '', code: '', name: '', floorsCount: 2 });
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'buildings');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddRoomWithBeds = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !canPlace) return;
    const building = buildings.find((b) => b.id === roomForm.buildingId);
    if (!building) {
      notify('Pilih Gedung', 'Silakan pilih gedung terlebih dahulu.', 'error');
      return;
    }
    const dorm = dorms.find((d) => d.id === building.dormId);
    const cap = Math.min(Math.max(Number(roomForm.capacity), 1), 32);

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const roomRef = doc(collection(db, 'rooms'));
      batch.set(roomRef, {
        dormId: building.dormId,
        dormName: dorm?.name || '',
        buildingId: building.id,
        buildingName: building.name,
        floorNumber: Number(roomForm.floorNumber),
        roomNumber: roomForm.roomNumber.trim().slice(0, 40),
        capacity: cap,
        occupiedCount: 0,
        leaderId: '',
        leaderName: roomForm.leaderName.trim().slice(0, 120),
        wardenId: '',
        wardenName: roomForm.wardenName.trim().slice(0, 120),
        createdAt: serverTimestamp(),
      });

      // Automatically generate bed units for visual floorplan integrity
      for (let i = 1; i <= cap; i++) {
        const bedRef = doc(collection(db, 'beds'));
        batch.set(bedRef, {
          roomId: roomRef.id,
          dormId: building.dormId,
          bedCode: `${roomForm.roomNumber.trim()}-B${String(i).padStart(2, '0')}`,
          status: 'kosong',
          studentId: '',
          studentName: '',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      notify('Kamar & Tempat Tidur Dibuat', `Kamar ${roomForm.roomNumber} (${cap} kasur).`, 'navy');
      setRoomModal(false);
      setRoomForm({
        buildingId: '',
        floorNumber: 1,
        roomNumber: '',
        capacity: 8,
        wardenName: '',
        leaderName: '',
      });
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'rooms');
    } finally {
      setSubmitting(false);
    }
  };

  // Validated atomic placement preventing double-occupancy & exceeding room capacity
  const handlePlaceStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!placeModal || !profile || !canPlace) return;
    const { room, bed } = placeModal;
    const student = students.find((s) => s.id === placeForm.studentId);
    if (!student) {
      notify('Pilih Santri', 'Pilih santri yang akan ditempatkan.', 'error');
      return;
    }

    // Double occupancy & capacity guard
    if (bed.status === 'terisi' && bed.studentId && bed.studentId !== student.id) {
      notify('Tempat Tidur Terisi', 'Satu tempat tidur tidak boleh ditempati dua santri aktif.', 'error');
      return;
    }
    if (room.occupiedCount >= room.capacity && bed.status !== 'terisi') {
      notify('Kapasitas Kamar Penuh', `Kamar ${room.roomNumber} sudah mencapai kapasitas maksimal.`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const batch = writeBatch(db);

      // Release previous bed/room if student is moving from another room
      if (student.bedId && student.bedId !== bed.id) {
        const oldBedRef = doc(db, 'beds', student.bedId);
        batch.update(oldBedRef, {
          status: 'kosong',
          studentId: '',
          studentName: '',
          updatedAt: serverTimestamp(),
        });
      }
      if (student.roomId && student.roomId !== room.id) {
        const oldRoom = rooms.find((r) => r.id === student.roomId);
        if (oldRoom && oldRoom.occupiedCount > 0) {
          batch.update(doc(db, 'rooms', oldRoom.id), {
            occupiedCount: oldRoom.occupiedCount - 1,
          });
        }
      }

      // Assign new bed & room
      batch.update(doc(db, 'beds', bed.id), {
        status: 'terisi',
        studentId: student.id,
        studentName: student.fullName,
        updatedAt: serverTimestamp(),
      });

      const incrementCount = student.roomId !== room.id ? 1 : 0;
      batch.update(doc(db, 'rooms', room.id), {
        occupiedCount: Math.min(room.occupiedCount + incrementCount, room.capacity),
      });

      const roomLabel = `${room.buildingName || 'Gedung'} · Kamar ${room.roomNumber}`;
      batch.update(doc(db, 'students', student.id), {
        dormId: room.dormId,
        dormName: room.dormName || '',
        roomId: room.id,
        roomLabel,
        bedId: bed.id,
        bedCode: bed.bedCode,
        updatedAt: serverTimestamp(),
      });

      // Preserve history in room_assignments
      const assignRef = doc(collection(db, 'room_assignments'));
      batch.set(assignRef, {
        studentId: student.id,
        studentName: student.fullName,
        dormId: room.dormId,
        roomId: room.id,
        roomLabel,
        bedId: bed.id,
        bedCode: bed.bedCode,
        startDate: placeForm.startDate,
        endDate: '',
        status: student.roomId ? 'pindah' : 'aktif',
        reason: placeForm.reason.trim().slice(0, 300),
        createdBy: profile.uid,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      await recordAuditLog({
        actorId: profile.uid,
        actorName: profile.fullName,
        actorRole: profile.role,
        action: 'ASSIGN_BED',
        targetType: 'rooms',
        targetId: room.id,
        summary: `Menempatkan ${student.fullName} di ${roomLabel} (${bed.bedCode})`,
      });
      notify('Penempatan Berhasil', `${student.fullName} → ${bed.bedCode}`, 'navy');
      setPlaceModal(null);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'room_assignments');
    } finally {
      setSubmitting(false);
    }
  };

  const visibleRooms =
    selectedDormId === 'all' ? rooms : rooms.filter((r) => r.dormId === selectedDormId);

  return (
    <div>
      <PageHeader
        title="Gedung, Kamar & Denah Penghuni"
        subtitle="Hierarki Kompleks → Gedung → Lantai → Kamar → Tempat Tidur → Santri dengan validasi kapasitas dan riwayat perpindahan."
        actions={
          canPlace && (
            <>
              {isAdmin && (
                <>
                  <button onClick={() => setDormModal(true)} className={btnSecondary}>
                    <Plus className="w-4 h-4" /> Asrama
                  </button>
                  <button
                    onClick={() => {
                      setBuildingForm((prev) => ({
                        ...prev,
                        dormId: dorms[0]?.id || '',
                      }));
                      setBuildingModal(true);
                    }}
                    className={btnSecondary}
                  >
                    <Building2 className="w-4 h-4" /> Gedung
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  setRoomForm((prev) => ({
                    ...prev,
                    buildingId: buildings[0]?.id || '',
                  }));
                  setRoomModal(true);
                }}
                className={btnPrimary}
              >
                <BedDouble className="w-4 h-4" /> Tambah Kamar
              </button>
            </>
          )
        }
      />

      {/* Tabs & Dorm Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#DFE2E8] rounded-lg">
          <button
            onClick={() => setTab('denah')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
              tab === 'denah' ? 'bg-[#243B64] text-white' : 'text-[#616773] hover:text-[#243B64]'
            }`}
          >
            Denah Kamar & Kasur
          </button>
          <button
            onClick={() => setTab('riwayat')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              tab === 'riwayat' ? 'bg-[#243B64] text-white' : 'text-[#616773] hover:text-[#243B64]'
            }`}
          >
            <History className="w-3.5 h-3.5" /> Histori Perpindahan
          </button>
        </div>

        {tab === 'denah' && dorms.length > 0 && (
          <select
            value={selectedDormId}
            onChange={(e) => setSelectedDormId(e.target.value)}
            className={`${inputCls} sm:w-64`}
          >
            <option value="all">Semua Kompleks Asrama</option>
            {dorms.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.gender})
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="h-64 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : tab === 'riwayat' ? (
        assignments.length === 0 ? (
          <EmptyState
            title="Belum Ada Riwayat Penempatan"
            description="Histori penempatan dan perpindahan kamar akan tercatat otomatis setiap kali Anda menempatkan santri ke tempat tidur."
          />
        ) : (
          <div className="bg-white border border-[#DFE2E8] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5F0E6]/60 border-b border-[#DFE2E8] text-xs font-semibold text-[#243B64]">
                    <th className="py-3 px-4">Tanggal Mulai</th>
                    <th className="py-3 px-4">Santri</th>
                    <th className="py-3 px-4">Kamar & Kasur</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F3F5] text-sm">
                  {assignments.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4 text-xs tabular-nums text-[#616773]">
                        {a.startDate}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#30343B]">{a.studentName}</td>
                      <td className="py-3 px-4 text-xs text-[#30343B]">
                        {a.roomLabel} · {a.bedCode}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          label={a.status.toUpperCase()}
                          tone={a.status === 'aktif' ? 'navy' : 'gold'}
                        />
                      </td>
                      <td className="py-3 px-4 text-xs text-[#616773]">{a.reason || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : visibleRooms.length === 0 ? (
        <EmptyState
          title="Belum Ada Kamar Terdaftar"
          description="Mulai dengan menambahkan Kompleks Asrama, lalu Gedung, kemudian Kamar beserta kapasitas tempat tidurnya."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleRooms.map((room) => {
            const roomBeds = beds
              .filter((b) => b.roomId === room.id)
              .sort((a, b) => a.bedCode.localeCompare(b.bedCode));
            const pct = room.capacity > 0 ? Math.round((room.occupiedCount / room.capacity) * 100) : 0;

            return (
              <div key={room.id} className="bg-white border border-[#DFE2E8] rounded-xl p-5">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <p className="text-[11px] text-[#947439] font-medium">
                      {room.dormName} · {room.buildingName} · Lt. {room.floorNumber}
                    </p>
                    <h3 className="font-display text-lg font-semibold text-[#243B64]">
                      Kamar {room.roomNumber}
                    </h3>
                    <p className="text-xs text-[#616773] mt-0.5">
                      Musyrif: {room.wardenName || '-'} · Ketua: {room.leaderName || '-'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-display text-base font-semibold text-[#243B64] tabular-nums">
                      {room.occupiedCount}/{room.capacity}
                    </span>
                    <p className="text-[11px] text-[#616773] tabular-nums">{pct}% terisi</p>
                  </div>
                </div>

                {/* Capacity progress bar (Navy/Gold — NO GREEN) */}
                <div className="h-1.5 bg-[#F2F3F5] rounded-full overflow-hidden mb-4">
                  <div
                    className={`h-full rounded-full ${pct >= 100 ? 'bg-[#991B1B]' : 'bg-[#243B64]'}`}
                    style={{ width: `${Math.min(pct, 100)}%` }}
                  />
                </div>

                {/* Visual Denah Tempat Tidur */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {roomBeds.map((bed) => {
                    const isFilled = bed.status === 'terisi';
                    return (
                      <button
                        key={bed.id}
                        type="button"
                        disabled={!canPlace}
                        onClick={() => {
                          setPlaceForm({
                            studentId: bed.studentId || '',
                            startDate: new Date().toISOString().slice(0, 10),
                            reason: 'Penempatan kamar',
                          });
                          setPlaceModal({ room, bed });
                        }}
                        className={`text-left p-2.5 rounded-lg border transition-colors ${
                          isFilled
                            ? 'bg-[#E8EDF5] border-[#243B64]/30 text-[#243B64]'
                            : 'bg-[#F5F0E6]/60 border-dashed border-[#C6A66B] text-[#616773] hover:bg-[#F5F0E6]'
                        } ${canPlace ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-semibold">
                            {bed.bedCode.split('-').pop()}
                          </span>
                          {!isFilled && canPlace && <UserPlus className="w-3 h-3 text-[#947439]" />}
                        </div>
                        <p className="text-[11px] font-medium truncate mt-1">
                          {isFilled ? bed.studentName : 'Kosong'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Asrama */}
      <Modal open={dormModal} onClose={() => setDormModal(false)} title="Tambah Kompleks Asrama">
        <form onSubmit={handleAddDorm} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kode Asrama" required>
              <input
                required
                value={dormForm.code}
                onChange={(e) => setDormForm({ ...dormForm, code: e.target.value })}
                className={inputCls}
                placeholder="ASR-A"
              />
            </Field>
            <Field label="Unit" required>
              <select
                value={dormForm.gender}
                onChange={(e) => setDormForm({ ...dormForm, gender: e.target.value as 'putra' | 'putri' })}
                className={inputCls}
              >
                <option value="putra">Putra</option>
                <option value="putri">Putri</option>
              </select>
            </Field>
          </div>
          <Field label="Nama Asrama" required>
            <input
              required
              value={dormForm.name}
              onChange={(e) => setDormForm({ ...dormForm, name: e.target.value })}
              className={inputCls}
              placeholder="Asrama Al-Farabi"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Mudir / Kepala">
              <input
                value={dormForm.mudirName}
                onChange={(e) => setDormForm({ ...dormForm, mudirName: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Estimasi Kapasitas" required>
              <input
                type="number"
                required
                min={1}
                value={dormForm.capacity}
                onChange={(e) => setDormForm({ ...dormForm, capacity: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setDormModal(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Gedung */}
      <Modal open={buildingModal} onClose={() => setBuildingModal(false)} title="Tambah Gedung">
        <form onSubmit={handleAddBuilding} className="space-y-4">
          <Field label="Kompleks Asrama" required>
            <select
              required
              value={buildingForm.dormId}
              onChange={(e) => setBuildingForm({ ...buildingForm, dormId: e.target.value })}
              className={inputCls}
            >
              <option value="">Pilih asrama</option>
              {dorms.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kode Gedung" required>
              <input
                required
                value={buildingForm.code}
                onChange={(e) => setBuildingForm({ ...buildingForm, code: e.target.value })}
                className={inputCls}
                placeholder="GD-01"
              />
            </Field>
            <Field label="Jumlah Lantai" required>
              <input
                type="number"
                required
                min={1}
                max={12}
                value={buildingForm.floorsCount}
                onChange={(e) => setBuildingForm({ ...buildingForm, floorsCount: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Nama Gedung" required>
            <input
              required
              value={buildingForm.name}
              onChange={(e) => setBuildingForm({ ...buildingForm, name: e.target.value })}
              className={inputCls}
              placeholder="Gedung Ibnu Sina"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setBuildingModal(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Kamar + Auto Beds */}
      <Modal
        open={roomModal}
        onClose={() => setRoomModal(false)}
        title="Tambah Kamar & Tempat Tidur"
        subtitle="Sistem membuat unit tempat tidur otomatis sesuai kapasitas kamar."
      >
        <form onSubmit={handleAddRoomWithBeds} className="space-y-4">
          <Field label="Gedung" required>
            <select
              required
              value={roomForm.buildingId}
              onChange={(e) => setRoomForm({ ...roomForm, buildingId: e.target.value })}
              className={inputCls}
            >
              <option value="">Pilih gedung</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Lantai" required>
              <input
                type="number"
                required
                min={1}
                max={20}
                value={roomForm.floorNumber}
                onChange={(e) => setRoomForm({ ...roomForm, floorNumber: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
            <Field label="Nomor Kamar" required>
              <input
                required
                value={roomForm.roomNumber}
                onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
                className={inputCls}
                placeholder="101"
              />
            </Field>
            <Field label="Kapasitas Kasur" required>
              <input
                type="number"
                required
                min={1}
                max={32}
                value={roomForm.capacity}
                onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Musyrif / Pengurus">
              <input
                value={roomForm.wardenName}
                onChange={(e) => setRoomForm({ ...roomForm, wardenName: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Ketua Kamar">
              <input
                value={roomForm.leaderName}
                onChange={(e) => setRoomForm({ ...roomForm, leaderName: e.target.value })}
                className={inputCls}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setRoomModal(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Kamar
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Penempatan Santri */}
      <Modal
        open={!!placeModal}
        onClose={() => setPlaceModal(null)}
        title={`Penempatan Kasur ${placeModal?.bed.bedCode || ''}`}
        subtitle={
          placeModal
            ? `${placeModal.room.buildingName || 'Gedung'} · Kamar ${placeModal.room.roomNumber}`
            : ''
        }
      >
        <form onSubmit={handlePlaceStudent} className="space-y-4">
          <Field label="Pilih Santri" required>
            <select
              required
              value={placeForm.studentId}
              onChange={(e) => setPlaceForm({ ...placeForm, studentId: e.target.value })}
              className={inputCls}
            >
              <option value="">-- Pilih santri --</option>
              {students
                .filter((s) => s.status !== 'arsip')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} (NIS {s.nis}){s.roomLabel ? ` — ${s.roomLabel}` : ''}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Tanggal Mulai Penempatan" required>
            <input
              type="date"
              required
              value={placeForm.startDate}
              onChange={(e) => setPlaceForm({ ...placeForm, startDate: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Keterangan / Alasan">
            <input
              value={placeForm.reason}
              onChange={(e) => setPlaceForm({ ...placeForm, reason: e.target.value })}
              className={inputCls}
              placeholder="Penempatan tahun ajaran baru / pindah kamar"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setPlaceModal(null)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Penempatan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
