import { useState, type FormEvent } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../ui/ToastProvider';

export function FirstLoginPasswordModal() {
  const { profile, changeOwnPassword, logout } = useAuth();
  const { notify } = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile?.mustChangePassword) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      await changeOwnPassword(newPassword);
      notify('Password Diperbarui', 'Akun Anda kini siap digunakan.', 'navy');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B2D4E]/75 p-4">
      <div className="bg-white border border-[#DFE2E8] rounded-xl max-w-md w-full p-7">
        <div className="w-10 h-10 rounded-lg bg-[#F5F0E6] text-[#243B64] flex items-center justify-center mb-4">
          <KeyRound className="w-5 h-5" />
        </div>
        <h2 className="font-display text-lg font-semibold text-[#243B64]">
          Wajib Ganti Password Awal
        </h2>
        <p className="text-sm text-[#616773] mt-1.5 leading-relaxed">
          Demi keamanan akun Anda, silakan ganti password sementara sebelum mulai mengakses dashboard
          SIMAS Pesantren.
        </p>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-[#FEE2E2] text-xs text-[#991B1B]">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 mt-5">
          <div>
            <label className="block text-xs font-medium text-[#30343B] mb-1.5">
              Password Baru
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              required
              className="w-full px-3.5 py-2.5 text-sm border border-[#DFE2E8] rounded-lg focus:border-[#243B64] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#30343B] mb-1.5">
              Konfirmasi Password Baru
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi password baru"
              required
              className="w-full px-3.5 py-2.5 text-sm border border-[#DFE2E8] rounded-lg focus:border-[#243B64] focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={logout}
              className="text-xs font-medium text-[#616773] hover:text-[#243B64] cursor-pointer"
            >
              Keluar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#243B64] text-white rounded-lg hover:bg-[#1B2D4E] cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Simpan Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
