import { useEffect, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { Download } from 'lucide-react';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/exportUtils';
import { db } from '../../lib/firebase';
import {
  ATTENDANCE_STATUS_LABELS,
  INCIDENT_CATEGORY_LABELS,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  type Attendance,
  type CleaningRecord,
  type FacilityAsset,
  type IncidentRecord,
  type LeaveRequest,
  type Student,
} from '../../types/simas';
import { MetricBlock, PageHeader } from '../ui/Common';

export function ReportsView() {
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [cleaning, setCleaning] = useState<CleaningRecord[]>([]);
  const [assets, setAssets] = useState<FacilityAsset[]>([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [s, a, l, inc, cl, as] = await Promise.all([
          getDocs(query(collection(db, 'students'), limit(300))),
          getDocs(query(collection(db, 'attendances'), limit(300))),
          getDocs(query(collection(db, 'leave_requests'), limit(200))),
          getDocs(query(collection(db, 'incident_records'), limit(150))),
          getDocs(query(collection(db, 'cleaning_records'), limit(150))),
          getDocs(query(collection(db, 'facility_assets'), limit(150))),
        ]);
        setStudents(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
        setAttendances(a.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attendance, 'id'>) })));
        setLeaves(l.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequest, 'id'>) })));
        setIncidents(inc.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IncidentRecord, 'id'>) })));
        setCleaning(cl.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CleaningRecord, 'id'>) })));
        setAssets(as.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FacilityAsset, 'id'>) })));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const cards = [
    {
      title: 'Laporan Data Santri',
      desc: `${students.length} data santri tercatat (${students.filter((x) => x.status === 'aktif').length} aktif).`,
      headers: ['NIS', 'Nama Lengkap', 'Unit', 'Kelas', 'Asrama', 'Kamar', 'Status'],
      rows: students.map((x) => [
        x.nis,
        x.fullName,
        x.gender,
        x.className,
        x.dormName || '-',
        x.roomLabel || '-',
        x.status,
      ]),
      file: 'laporan-santri',
    },
    {
      title: 'Laporan Absensi',
      desc: `${attendances.length} catatan kehadiran (${attendances.filter((x) => x.status === 'hadir').length} hadir).`,
      headers: ['Tanggal', 'Sesi', 'Nama Santri', 'Status', 'Catatan'],
      rows: attendances.map((x) => [
        x.date,
        x.sessionType,
        x.studentName,
        ATTENDANCE_STATUS_LABELS[x.status],
        x.notes || '-',
      ]),
      file: 'laporan-absensi',
    },
    {
      title: 'Laporan Perizinan Keluar',
      desc: `${leaves.length} total izin (${leaves.filter((x) => x.status === 'terlambat_kembali').length} terlambat).`,
      headers: ['Santri', 'Jenis', 'Tujuan', 'Keluar', 'Kembali', 'Status'],
      rows: leaves.map((x) => [
        x.studentName,
        LEAVE_TYPE_LABELS[x.leaveType],
        x.destination,
        x.outDate,
        x.returnDate,
        LEAVE_STATUS_LABELS[x.status],
      ]),
      file: 'laporan-perizinan',
    },
    {
      title: 'Laporan Kedisiplinan',
      desc: `${incidents.length} kejadian tercatat (data internal terbatas).`,
      headers: ['Tanggal', 'Santri', 'Kategori', 'Lokasi', 'Status'],
      rows: incidents.map((x) => [
        x.date,
        x.studentName,
        INCIDENT_CATEGORY_LABELS[x.category],
        x.location,
        x.status,
      ]),
      file: 'laporan-kedisiplinan',
    },
    {
      title: 'Laporan Kebersihan & Piket',
      desc: `${cleaning.length} hasil inspeksi (${cleaning.filter((x) => x.status === 'selesai').length} selesai).`,
      headers: ['Tanggal', 'Lokasi', 'Area', 'Status', 'Petugas'],
      rows: cleaning.map((x) => [x.date, x.roomLabel, x.area, x.status, x.picName || '-']),
      file: 'laporan-kebersihan',
    },
    {
      title: 'Laporan Inventaris & Aset',
      desc: `${assets.length} jenis aset (${assets.filter((x) => x.condition === 'rusak').length} rusak).`,
      headers: ['Kode', 'Nama Aset', 'Kategori', 'Lokasi', 'Jumlah', 'Kondisi'],
      rows: assets.map((x) => [x.assetCode, x.name, x.category, x.location, x.quantity, x.condition]),
      file: 'laporan-inventaris',
    },
  ];

  return (
    <div>
      <PageHeader
        title="Laporan & Analitik Terpadu"
        subtitle="Ekspor laporan resmi operasional asrama langsung dari Cloud Firestore ke format PDF, Excel (.xlsx), dan CSV."
      />

      {loading ? (
        <div className="h-64 bg-white border border-[#DFE2E8] rounded-xl animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <MetricBlock label="Total Santri" value={students.length} />
            <MetricBlock label="Rekam Absensi" value={attendances.length} />
            <MetricBlock label="Dokumen Izin" value={leaves.length} accent="gold" />
            <MetricBlock
              label="Izin Terlambat"
              value={leaves.filter((l) => l.status === 'terlambat_kembali').length}
              accent={leaves.some((l) => l.status === 'terlambat_kembali') ? 'crimson' : 'neutral'}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {cards.map((c) => (
              <div
                key={c.file}
                className="bg-white border border-[#DFE2E8] rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <h2 className="font-display text-base font-semibold text-[#243B64]">{c.title}</h2>
                  <p className="text-xs text-[#616773] mt-1">{c.desc}</p>
                </div>
                <div className="flex flex-wrap gap-2 pt-3 border-t border-[#F2F3F5]">
                  <button
                    onClick={() => exportToPDF(c.file, c.title, `Diekspor ${new Date().toLocaleDateString('id-ID')}`, c.headers, c.rows)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#243B64] text-white hover:bg-[#1B2D4E] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Ekspor PDF
                  </button>
                  <button
                    onClick={() => exportToExcel(c.file, c.title, c.headers, c.rows)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#C6A66B] bg-[#F5F0E6] text-[#243B64] hover:bg-[#EBE3D3] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Ekspor Excel
                  </button>
                  <button
                    onClick={() => exportToCSV(c.file, c.headers, c.rows)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#DFE2E8] text-[#30343B] hover:bg-[#F2F3F5] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
