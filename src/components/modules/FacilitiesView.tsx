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
  writeBatch,
} from 'firebase/firestore';
import { ArrowDownLeft, ArrowUpRight, Loader2, Plus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { isStaffRole } from '../../lib/permissions';
import type {
  FacilityAsset,
  InventoryTransaction,
  MaintenanceReport,
} from '../../types/simas';
import { btnPrimary, btnSecondary, EmptyState, Field, inputCls, Modal, PageHeader, StatusLabel } from '../ui/Common';
import { useToast } from '../ui/ToastProvider';

export function FacilitiesView() {
  const { profile } = useAuth();
  const { notify } = useToast();
  const role = profile?.role || 'santri';
  const isStaff = isStaffRole(role);

  const [tab, setTab] = useState<'aset' | 'kerusakan' | 'mutasi'>('aset');
  const [assets, setAssets] = useState<FacilityAsset[]>([]);
  const [reports, setReports] = useState<MaintenanceReport[]>([]);
  const [txs, setTxs] = useState<InventoryTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  const [assetModal, setAssetModal] = useState(false);
  const [reportModal, setReportModal] = useState(false);
  const [txModal, setTxModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [assetForm, setAssetForm] = useState({
    assetCode: '',
    name: '',
    category: 'Mebel',
    location: '',
    quantity: 1,
    condition: 'baik' as FacilityAsset['condition'],
    notes: '',
  });
  const [reportForm, setReportForm] = useState({
    assetName: '',
    roomLabel: '',
    description: '',
    priority: 'sedang' as MaintenanceReport['priority'],
  });
  const [txForm, setTxForm] = useState({
    assetId: '',
    type: 'masuk' as 'masuk' | 'keluar',
    quantity: 1,
    date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const loadData = async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [aSnap, rSnap] = await Promise.all([
        getDocs(query(collection(db, 'facility_assets'), limit(150))),
        getDocs(
          isStaff || role === 'ketua_kamar'
            ? query(collection(db, 'maintenance_reports'), orderBy('createdAt', 'desc'), limit(100))
            : query(
                collection(db, 'maintenance_reports'),
                where('reportedBy', '==', profile.uid),
                limit(50)
              )
        ),
      ]);
      setAssets(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FacilityAsset, 'id'>) })));
      setReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MaintenanceReport, 'id'>) })));

      if (isStaff) {
        const txSnap = await getDocs(
          query(collection(db, 'inventory_transactions'), orderBy('createdAt', 'desc'), limit(100))
        );
        setTxs(
          txSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryTransaction, 'id'>) }))
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'facility_assets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, role]);

  const handleAddAsset = async (e: FormEvent) => {
    e.preventDefault();
    if (!isStaff) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'facility_assets'), {
        assetCode: assetForm.assetCode.trim().slice(0, 48),
        name: assetForm.name.trim().slice(0, 120),
        category: assetForm.category.trim().slice(0, 80),
        dormId: '',
        roomId: '',
        location: assetForm.location.trim().slice(0, 120),
        quantity: Number(assetForm.quantity),
        condition: assetForm.condition,
        notes: assetForm.notes.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });
      notify('Aset Ditambahkan', assetForm.name, 'navy');
      setAssetModal(false);
      setAssetForm({ assetCode: '', name: '', category: 'Mebel', location: '', quantity: 1, condition: 'baik', notes: '' });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'facility_assets');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'maintenance_reports'), {
        assetName: reportForm.assetName.trim().slice(0, 120),
        roomId: profile.assignedRoomId || '',
        roomLabel: reportForm.roomLabel.trim().slice(0, 120),
        dormId: profile.assignedDormId || '',
        description: reportForm.description.trim().slice(0, 600),
        priority: reportForm.priority,
        status: 'baru',
        resolutionNotes: '',
        reportedBy: profile.uid,
        reporterName: profile.fullName,
        createdAt: serverTimestamp(),
      });
      notify('Laporan Kerusakan Terkirim', reportForm.assetName, 'gold');
      setReportModal(false);
      setReportForm({ assetName: '', roomLabel: '', description: '', priority: 'sedang' });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'maintenance_reports');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTx = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !isStaff) return;
    const asset = assets.find((a) => a.id === txForm.assetId);
    if (!asset) {
      notify('Pilih Barang', 'Pilih aset/inventaris terlebih dahulu.', 'error');
      return;
    }
    const qty = Number(txForm.quantity);
    const nextQty = txForm.type === 'masuk' ? asset.quantity + qty : asset.quantity - qty;
    if (nextQty < 0) {
      notify('Stok Tidak Cukup', `Stok tersedia saat ini: ${asset.quantity}.`, 'error');
      return;
    }
    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const txRef = doc(collection(db, 'inventory_transactions'));
      batch.set(txRef, {
        assetId: asset.id,
        assetName: asset.name,
        type: txForm.type,
        quantity: qty,
        date: txForm.date,
        notes: txForm.notes.trim().slice(0, 300),
        recordedBy: profile.uid,
        recordedByName: profile.fullName,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'facility_assets', asset.id), { quantity: nextQty });
      await batch.commit();
      notify('Mutasi Stok Disimpan', `${asset.name} → stok baru ${nextQty}`, 'navy');
      setTxModal(false);
      setTxForm({ ...txForm, quantity: 1, notes: '' });
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'inventory_transactions');
    } finally {
      setSubmitting(false);
    }
  };

  const updateReportStatus = async (r: MaintenanceReport, status: MaintenanceReport['status']) => {
    if (!isStaff) return;
    try {
      await updateDoc(doc(db, 'maintenance_reports', r.id), { status });
      notify('Status Diperbarui', `${r.assetName} → ${status}`, 'navy');
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `maintenance_reports/${r.id}`);
    }
  };

  return (
    <div>
      <PageHeader
        title="Fasilitas, Kerusakan & Inventaris"
        subtitle="Kelola aset kamar, laporan kerusakan dari penghuni, serta histori mutasi stok barang masuk dan keluar."
        actions={
          <>
            <button onClick={() => setReportModal(true)} className={btnSecondary}>
              <Plus className="w-4 h-4" /> Lapor Kerusakan
            </button>
            {isStaff && (
              <>
                <button
                  onClick={() => {
                    setTxForm((p) => ({ ...p, assetId: assets[0]?.id || '' }));
                    setTxModal(true);
                  }}
                  className={btnSecondary}
                >
                  Mutasi Stok
                </button>
                <button onClick={() => setAssetModal(true)} className={btnPrimary}>
                  <Plus className="w-4 h-4" /> Tambah Aset
                </button>
              </>
            )}
          </>
        }
      />

      <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#DFE2E8] rounded-lg mb-5">
        <button
          onClick={() => setTab('aset')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'aset' ? 'bg-[#243B64] text-white' : 'text-[#616773]'
          }`}
        >
          Daftar Aset ({assets.length})
        </button>
        <button
          onClick={() => setTab('kerusakan')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'kerusakan' ? 'bg-[#243B64] text-white' : 'text-[#616773]'
          }`}
        >
          Laporan Kerusakan ({reports.length})
        </button>
        {isStaff && (
          <button
            onClick={() => setTab('mutasi')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === 'mutasi' ? 'bg-[#243B64] text-white' : 'text-[#616773]'
            }`}
          >
            Mutasi Stok ({txs.length})
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-56 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : tab === 'aset' ? (
        assets.length === 0 ? (
          <EmptyState
            title="Belum Ada Data Inventaris"
            description="Tambahkan tempat tidur, lemari, lampu, kipas angin, dan perlengkapan asrama lainnya."
          />
        ) : (
          <div className="bg-white border border-[#DFE2E8] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5F0E6]/60 border-b border-[#DFE2E8] text-xs font-semibold text-[#243B64]">
                    <th className="py-3 px-4">Kode</th>
                    <th className="py-3 px-4">Nama Aset</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4">Lokasi</th>
                    <th className="py-3 px-4 text-right">Jumlah</th>
                    <th className="py-3 px-4">Kondisi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F3F5] text-sm">
                  {assets.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4 font-mono text-xs text-[#243B64]">{a.assetCode}</td>
                      <td className="py-3 px-4 font-medium text-[#30343B]">{a.name}</td>
                      <td className="py-3 px-4 text-xs text-[#616773]">{a.category}</td>
                      <td className="py-3 px-4 text-xs text-[#616773]">{a.location}</td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#243B64]">
                        {a.quantity}
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          label={
                            a.condition === 'baik'
                              ? 'Baik'
                              : a.condition === 'perlu_servis'
                                ? 'Perlu Servis'
                                : 'Rusak'
                          }
                          tone={
                            a.condition === 'baik'
                              ? 'navy'
                              : a.condition === 'perlu_servis'
                                ? 'ochre'
                                : 'crimson'
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : tab === 'kerusakan' ? (
        reports.length === 0 ? (
          <EmptyState
            title="Belum Ada Laporan Kerusakan"
            description="Laporan kerusakan yang diajukan santri, ketua kamar, atau pengurus akan tampil di sini."
          />
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="bg-white border border-[#DFE2E8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-semibold text-[#243B64]">
                      {r.assetName}
                    </h3>
                    <StatusLabel
                      label={r.status.toUpperCase()}
                      tone={
                        r.status === 'selesai'
                          ? 'navy'
                          : r.priority === 'tinggi'
                            ? 'crimson'
                            : 'gold'
                      }
                    />
                  </div>
                  <p className="text-xs text-[#616773] mt-1">
                    {r.roomLabel} · Prioritas {r.priority} · Pelapor: {r.reporterName || '-'}
                  </p>
                  <p className="text-sm text-[#30343B] mt-2">{r.description}</p>
                </div>
                {isStaff && r.status !== 'selesai' && (
                  <div className="flex gap-2 shrink-0">
                    {r.status === 'baru' && (
                      <button
                        onClick={() => updateReportStatus(r, 'dikerjakan')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F5F0E6] text-[#243B64] cursor-pointer"
                      >
                        Proses
                      </button>
                    )}
                    <button
                      onClick={() => updateReportStatus(r, 'selesai')}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#243B64] text-white cursor-pointer"
                    >
                      Selesai
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : txs.length === 0 ? (
        <EmptyState
          title="Belum Ada Mutasi Stok"
          description="Catat barang masuk dan keluar untuk memperbarui jumlah inventaris secara otomatis."
        />
      ) : (
        <div className="bg-white border border-[#DFE2E8] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F0E6]/60 border-b border-[#DFE2E8] text-xs font-semibold text-[#243B64]">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Barang</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-right">Jumlah</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4">Pencatat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-sm">
                {txs.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 px-4 text-xs tabular-nums text-[#616773]">{tx.date}</td>
                    <td className="py-3 px-4 font-medium text-[#30343B]">{tx.assetName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          tx.type === 'masuk' ? 'text-[#243B64]' : 'text-[#9A5813]'
                        }`}
                      >
                        {tx.type === 'masuk' ? (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                        {tx.type === 'masuk' ? 'Masuk' : 'Keluar'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold">
                      {tx.quantity}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#616773]">{tx.notes || '-'}</td>
                    <td className="py-3 px-4 text-xs text-[#616773]">{tx.recordedByName || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      <Modal open={assetModal} onClose={() => setAssetModal(false)} title="Tambah Aset / Inventaris">
        <form onSubmit={handleAddAsset} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kode Aset" required>
              <input
                required
                value={assetForm.assetCode}
                onChange={(e) => setAssetForm({ ...assetForm, assetCode: e.target.value })}
                className={inputCls}
                placeholder="INV-001"
              />
            </Field>
            <Field label="Kategori" required>
              <input
                required
                value={assetForm.category}
                onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })}
                className={inputCls}
                placeholder="Mebel / Elektronik"
              />
            </Field>
          </div>
          <Field label="Nama Aset" required>
            <input
              required
              value={assetForm.name}
              onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
              className={inputCls}
              placeholder="Ranjang Tingkat Besi"
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Lokasi" required>
              <input
                required
                value={assetForm.location}
                onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })}
                className={inputCls}
                placeholder="Kamar 101"
              />
            </Field>
            <Field label="Jumlah" required>
              <input
                type="number"
                required
                min={0}
                value={assetForm.quantity}
                onChange={(e) => setAssetForm({ ...assetForm, quantity: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
            <Field label="Kondisi" required>
              <select
                value={assetForm.condition}
                onChange={(e) =>
                  setAssetForm({ ...assetForm, condition: e.target.value as FacilityAsset['condition'] })
                }
                className={inputCls}
              >
                <option value="baik">Baik</option>
                <option value="perlu_servis">Perlu Servis</option>
                <option value="rusak">Rusak</option>
              </select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setAssetModal(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Aset
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={reportModal} onClose={() => setReportModal(false)} title="Laporkan Kerusakan Fasilitas">
        <form onSubmit={handleAddReport} className="space-y-4">
          <Field label="Nama Fasilitas / Barang" required>
            <input
              required
              value={reportForm.assetName}
              onChange={(e) => setReportForm({ ...reportForm, assetName: e.target.value })}
              className={inputCls}
              placeholder="Lampu Kamar / Keran Kamar Mandi"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Lokasi / Kamar" required>
              <input
                required
                value={reportForm.roomLabel}
                onChange={(e) => setReportForm({ ...reportForm, roomLabel: e.target.value })}
                className={inputCls}
                placeholder="Kamar 102"
              />
            </Field>
            <Field label="Prioritas" required>
              <select
                value={reportForm.priority}
                onChange={(e) =>
                  setReportForm({ ...reportForm, priority: e.target.value as MaintenanceReport['priority'] })
                }
                className={inputCls}
              >
                <option value="rendah">Rendah</option>
                <option value="sedang">Sedang</option>
                <option value="tinggi">Tinggi</option>
              </select>
            </Field>
          </div>
          <Field label="Deskripsi Kerusakan" required>
            <textarea
              required
              rows={3}
              value={reportForm.description}
              onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })}
              className={inputCls}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setReportModal(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Kirim Laporan
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={txModal} onClose={() => setTxModal(false)} title="Mutasi Stok Inventaris">
        <form onSubmit={handleTx} className="space-y-4">
          <Field label="Pilih Barang" required>
            <select
              required
              value={txForm.assetId}
              onChange={(e) => setTxForm({ ...txForm, assetId: e.target.value })}
              className={inputCls}
            >
              <option value="">-- Pilih aset --</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (Stok: {a.quantity})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Jenis Mutasi" required>
              <select
                value={txForm.type}
                onChange={(e) => setTxForm({ ...txForm, type: e.target.value as 'masuk' | 'keluar' })}
                className={inputCls}
              >
                <option value="masuk">Barang Masuk</option>
                <option value="keluar">Barang Keluar</option>
              </select>
            </Field>
            <Field label="Jumlah" required>
              <input
                type="number"
                required
                min={1}
                value={txForm.quantity}
                onChange={(e) => setTxForm({ ...txForm, quantity: Number(e.target.value) })}
                className={inputCls}
              />
            </Field>
            <Field label="Tanggal" required>
              <input
                type="date"
                required
                value={txForm.date}
                onChange={(e) => setTxForm({ ...txForm, date: e.target.value })}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Keterangan">
            <input
              value={txForm.notes}
              onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })}
              className={inputCls}
              placeholder="Pembelian baru / penggantian rusak"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#DFE2E8]">
            <button type="button" onClick={() => setTxModal(false)} className={btnSecondary}>
              Batal
            </button>
            <button type="submit" disabled={submitting} className={btnPrimary}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Mutasi
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
