import { useState } from 'react';
import { Lock } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { hashPassword } from '../../utils/storage';

export function LockScreen() {
  const { data, isLocked, unlockApp } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  if (!isLocked || !data.settings.passwordHash) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = await hashPassword(pin);
    if (h === data.settings.passwordHash) {
      setError('');
      setPin('');
      unlockApp();
    } else {
      setError('Неверный пароль. Попробуйте снова.');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0e1116] p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl border border-[#252e3f] bg-[#141922] p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#334057] bg-[#1a212e] text-[#60a5fa]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#e6eaf0]">ПланПро</h1>
            <p className="text-xs text-[#94a3b8]">Доступ к локальной базе защищён паролем</p>
          </div>
        </div>

        <label className="mb-1.5 block text-xs font-medium text-[#94a3b8]">Пароль входа</label>
        <input
          type="password"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Введите пароль"
          className="w-full rounded-md border border-[#252e3f] bg-[#0e1116] px-3 py-2 text-sm text-[#e6eaf0] outline-none focus:border-[#3b82f6]"
        />
        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}

        <button
          type="submit"
          className="mt-4 w-full rounded-md bg-[#3b82f6] py-2 text-sm font-medium text-white transition-colors hover:bg-[#2563eb]"
        >
          Разблокировать
        </button>
      </form>
    </div>
  );
}
