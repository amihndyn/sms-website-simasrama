import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { firebaseProjectConfig } from '../../lib/firebase';
import { useToast } from '../ui/ToastProvider';

type AuthMode = 'login' | 'reset' | 'register';

export function LoginView() {
  const { login, resetPassword, registerAccount, loginError, clearError, firestoreOffline } =
    useAuth();
  const { notify } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [showSetupHelp, setShowSetupHelp] = useState(false);

  const validateEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();
    setResetSent(false);

    if (!validateEmail(email)) {
      setLocalError('Masukkan alamat email yang valid.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await resetPassword(email);
        setResetSent(true);
        notify('Tautan Reset Terkirim', 'Periksa kotak masuk email terdaftar Anda.', 'gold');
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Gagal mengirim email reset password.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setLocalError('Password minimal terdiri dari 6 karakter.');
      return;
    }

    if (mode === 'register' && fullName.trim().length < 3) {
      setLocalError('Nama lengkap minimal terdiri dari 3 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password, remember);
        notify('Berhasil Masuk', 'Selamat datang di SIMAS Pesantren.', 'navy');
      } else {
        await registerAccount(fullName, email, password);
        notify(
          'Akun Berhasil Dibuat',
          'Profil awal telah terdaftar. Peran administratif diatur oleh Super Admin.',
          'navy'
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal masuk ke sistem.';
      setLocalError(message);
      if (message.includes('belum diaktifkan')) {
        setShowSetupHelp(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = localError || loginError;

  return (
    <div className="min-h-screen bg-[#F5F0E6] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Architectural Panel */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 overflow-hidden bg-[#243B64]">
        <img
          src="/src/assets/images/login_campus_arch_1797992149271.jpg"
          alt="Arsitektur halaman asrama pesantren modern"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1B2D4E]/95 via-[#243B64]/55 to-[#243B64]/35" />

        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center gap-3.5">
            <img
              src="/src/assets/images/pesantren_emblem_1797992149786.jpg"
              alt="Lambang SIMAS Pesantren"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-[#C6A66B]/60"
            />
            <div>
              <p className="font-display text-lg font-semibold text-white tracking-tight">
                SIMAS Pesantren
              </p>
              <p className="text-xs text-[#F5F0E6]/85">Sistem Informasi Manajemen Asrama</p>
            </div>
          </div>

          <div className="max-w-lg">
            <h1 className="font-display text-3xl xl:text-4xl font-semibold text-white leading-tight [text-wrap:balance]">
              Pengelolaan asrama pesantren yang tertib, aman, dan terpadu.
            </h1>
            <p className="text-sm text-[#F5F0E6]/90 mt-4 leading-relaxed">
              Satu portal resmi untuk Super Admin, Mudir, Pengurus, Ketua Kamar, Santri, serta Orang
              Tua / Wali. Akses dibatasi otomatis sesuai peran setelah login Email dan Password.
            </p>
            <div className="mt-8 pt-6 border-t border-white/20 flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#F5F0E6]/85">
              <span>Autentikasi Email/Password</span>
              <span aria-hidden="true">·</span>
              <span>Basis Data Cloud Firestore</span>
              <span aria-hidden="true">·</span>
              <span>Kontrol Akses Berbasis Peran</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14 bg-[#FFFFFF]">
        <div className="w-full max-w-md mx-auto">
          {/* Mobile Brand Mark */}
          <div className="flex items-center gap-3 mb-8 lg:hidden">
            <img
              src="/src/assets/images/pesantren_emblem_1797992149786.jpg"
              alt="Lambang SIMAS Pesantren"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-[#C6A66B]/60"
            />
            <div>
              <p className="font-display text-base font-semibold text-[#243B64]">SIMAS Pesantren</p>
              <p className="text-xs text-[#616773]">Sistem Informasi Manajemen Asrama</p>
            </div>
          </div>

          <div className="mb-7">
            <p className="text-xs font-medium text-[#947439] tracking-wide mb-1.5">
              {mode === 'login'
                ? 'Akses Terverifikasi'
                : mode === 'reset'
                  ? 'Pemulihan Akun'
                  : 'Pendaftaran Awal'}
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#243B64]">
              {mode === 'login'
                ? 'Masuk ke Portal SIMAS'
                : mode === 'reset'
                  ? 'Reset Password Akun'
                  : 'Registrasi Akun Mandiri'}
            </h2>
            <p className="text-sm text-[#616773] mt-1.5 leading-relaxed">
              {mode === 'login'
                ? 'Gunakan email dan password resmi Anda. Sistem akan mengarahkan ke dashboard sesuai peran secara otomatis.'
                : mode === 'reset'
                  ? 'Masukkan email terdaftar untuk menerima tautan pemulihan password melalui Firebase Authentication.'
                  : 'Pendaftaran mandiri ditetapkan sebagai akun Santri. Penetapan peran pengurus dilakukan oleh Super Admin.'}
            </p>
          </div>

          {firestoreOffline && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#FEF3C7] border border-[#E5C27D] text-xs text-[#9A5813] leading-relaxed">
              Koneksi ke Cloud Firestore sedang tidak tersedia atau offline. Pastikan konfigurasi
              Firebase dan jaringan Anda aktif.
            </div>
          )}

          {activeError && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#FEE2E2] border border-[#F1BABA] flex items-start gap-2.5 text-xs text-[#991B1B] leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{activeError}</span>
            </div>
          )}

          {resetSent && (
            <div className="mb-5 p-3.5 rounded-lg bg-[#F5F0E6] border border-[#C6A66B] text-xs text-[#30343B] leading-relaxed">
              Tautan reset password telah dikirim jika alamat email tersebut terdaftar dan aktif di
              Firebase Authentication.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#30343B] mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Ahmad Fauzi"
                  autoComplete="name"
                  required
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#DFE2E8] rounded-lg text-[#30343B] focus:border-[#243B64] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1.5">
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#616773] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@pesantren.id"
                  autoComplete="email"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-[#DFE2E8] rounded-lg text-[#30343B] focus:border-[#243B64] focus:outline-none"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-[#30343B] mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#616773] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-[#DFE2E8] rounded-lg text-[#30343B] focus:border-[#243B64] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#616773] hover:text-[#243B64] cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-[#616773] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="w-4 h-4 rounded border-[#CBD2DD] accent-[#243B64]"
                  />
                  <span>Ingat perangkat ini</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setLocalError(null);
                    clearError();
                  }}
                  className="text-xs font-medium text-[#243B64] hover:text-[#947439] transition-colors cursor-pointer"
                >
                  Lupa Password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-[#243B64] hover:bg-[#1B2D4E] text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login'
                ? 'Masuk'
                : mode === 'reset'
                  ? 'Kirim Tautan Reset'
                  : 'Daftar Akun'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#DFE2E8] flex flex-wrap items-center justify-between gap-2 text-xs text-[#616773]">
            {mode === 'login' ? (
              <>
                <span>Belum memiliki akun santri?</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setLocalError(null);
                    clearError();
                  }}
                  className="font-medium text-[#243B64] hover:text-[#947439] cursor-pointer"
                >
                  Registrasi Mandiri
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLocalError(null);
                  setResetSent(false);
                  clearError();
                }}
                className="inline-flex items-center gap-1.5 font-medium text-[#243B64] hover:text-[#947439] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Kembali ke halaman Login
              </button>
            )}
          </div>

          {/* Setup Note for Email/Password Provider (never fakes connection) */}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setShowSetupHelp((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs text-[#616773] hover:text-[#243B64] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#947439]" />
              <span>Panduan aktivasi Email/Password Firebase</span>
            </button>

            {showSetupHelp && (
              <div className="mt-3 p-4 rounded-xl bg-[#F5F0E6] border border-[#DFD4BC] text-xs text-[#30343B] leading-relaxed space-y-2">
                <p className="font-semibold text-[#243B64]">
                  Proyek Terhubung: {firebaseProjectConfig.projectId}
                </p>
                <ol className="list-decimal list-inside space-y-1 text-[#30343B]">
                  <li>Buka Firebase Console → Authentication → Sign-in method.</li>
                  <li>Aktifkan provider <strong>Email/Password</strong>.</li>
                  <li>Nonaktifkan provider <strong>Google</strong> sesuai kebijakan SIMAS.</li>
                  <li>
                    Untuk 6 akun pengujian awal, buat melalui Manajemen Akun Super Admin atau
                    jalankan <code className="bg-white px-1 py-0.5 rounded">scripts/seed-accounts.ts</code> pada
                    mode development.
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
