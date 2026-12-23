/**
 * scripts/seed-accounts.ts
 *
 * Script seeding akun demo untuk SELURUH 6 role SIMAS Pesantren menggunakan
 * Firebase Admin SDK.
 *
 * KETENTUAN KEAMANAN:
 * - HANYA dijalankan pada environment development (NODE_ENV !== 'production').
 * - Password sementara unik dibuat secara acak dan ditampilkan hanya di terminal.
 * - Tidak menimpa password/profil pengguna yang sudah ada.
 * - Membutuhkan kredensial Firebase Admin SDK (user-owned Firebase project).
 *
 * Cara menjalankan:
 *   NODE_ENV=development npx tsx scripts/seed-accounts.ts
 */

import crypto from 'node:crypto';
import 'dotenv/config';

if (process.env.NODE_ENV === 'production') {
  console.error('DIBLOKIR: Script seed demo tidak boleh dijalankan pada environment production.');
  process.exit(1);
}

const requiredEnv = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'];
const missing = requiredEnv.filter((k) => !process.env[k]);
if (missing.length > 0) {
  console.error(
    `Variabel environment Admin SDK belum lengkap: ${missing.join(', ')}.\n` +
      'Isi di file .env lokal pada proyek Firebase milik Anda sebelum menjalankan seeding.'
  );
  process.exit(1);
}

interface DemoSeedSpec {
  role: 'super_admin' | 'mudir' | 'pengurus' | 'ketua_kamar' | 'santri' | 'orang_tua';
  email: string;
  fullName: string;
  phone: string;
}

const DEMO_ACCOUNTS: DemoSeedSpec[] = [
  {
    role: 'super_admin',
    email: process.env.BOOTSTRAP_ADMIN_EMAIL || 'superadmin@simas-demo.example.com',
    fullName: process.env.BOOTSTRAP_ADMIN_NAME || 'Super Admin SIMAS',
    phone: '081200000001',
  },
  {
    role: 'mudir',
    email: 'mudir@simas-demo.example.com',
    fullName: 'KH. Ahmad Fauzi (Mudir)',
    phone: '081200000002',
  },
  {
    role: 'pengurus',
    email: 'pengurus@simas-demo.example.com',
    fullName: 'Ustadz Muhammad Rizki',
    phone: '081200000003',
  },
  {
    role: 'ketua_kamar',
    email: 'ketuakamar@simas-demo.example.com',
    fullName: 'Abdullah Azzam (Ketua Kamar)',
    phone: '081200000004',
  },
  {
    role: 'santri',
    email: 'santri@simas-demo.example.com',
    fullName: 'Zaid Al-Harits',
    phone: '081200000005',
  },
  {
    role: 'orang_tua',
    email: 'orangtua@simas-demo.example.com',
    fullName: 'H. Hasan Basri (Wali Santri)',
    phone: '081200000006',
  },
];

function generateTemporaryPassword(): string {
  // Password sementara unik 16 karakter yang kuat
  return `Simas-${crypto.randomBytes(6).toString('base64url')}!`;
}

async function main() {
  // Dynamic import agar dependency firebase-admin hanya dimuat saat script dijalankan secara lokal
  const adminMod = await import('firebase-admin/app');
  const authMod = await import('firebase-admin/auth');
  const fsMod = await import('firebase-admin/firestore');

  const app = adminMod.getApps().length
    ? adminMod.getApp()
    : adminMod.initializeApp({
        credential: adminMod.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
        }),
      });

  const adminAuth = authMod.getAuth(app);
  const adminDb = fsMod.getFirestore(app);

  console.log('\n=== SEEDING AKUN DEMO SIMAS PESANTREN (DEVELOPMENT) ===\n');

  for (const spec of DEMO_ACCOUNTS) {
    try {
      let existingUser;
      try {
        existingUser = await adminAuth.getUserByEmail(spec.email);
      } catch {
        existingUser = null;
      }

      if (existingUser) {
        console.log(`[LEWATI] ${spec.role} (${spec.email}) sudah ada — UID: ${existingUser.uid}`);
        continue;
      }

      const tempPassword =
        spec.role === 'super_admin' && process.env.BOOTSTRAP_ADMIN_PASSWORD
          ? process.env.BOOTSTRAP_ADMIN_PASSWORD
          : generateTemporaryPassword();

      const created = await adminAuth.createUser({
        email: spec.email,
        password: tempPassword,
        displayName: spec.fullName,
        emailVerified: true,
        disabled: false,
      });

      await adminAuth.setCustomUserClaims(created.uid, {
        role: spec.role,
        simasActive: true,
      });

      await adminDb.collection('users').doc(created.uid).set({
        uid: created.uid,
        email: spec.email,
        fullName: spec.fullName,
        role: spec.role,
        isActive: true,
        mustChangePassword: true,
        phone: spec.phone,
        assignedDormId: '',
        assignedRoomId: '',
        linkedStudentIds: [],
        createdAt: fsMod.FieldValue.serverTimestamp(),
        updatedAt: fsMod.FieldValue.serverTimestamp(),
      });

      console.log(`[DIBUAT] ${spec.role.padEnd(12)} | ${spec.email} | TempPass: ${tempPassword}`);
    } catch (err) {
      console.error(`[GAGAL] ${spec.email}:`, err);
    }
  }

  console.log('\nSelesai. Simpan kredensial di atas secara aman dan ganti password saat login pertama.\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
