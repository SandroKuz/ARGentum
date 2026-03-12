import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, Lock, User } from 'lucide-react';

export default function AuthModal({ isOpen, onClose, onAuthSuccess }: { isOpen: boolean, onClose: () => void, onAuthSuccess: (user: any) => void }) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('buyer');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role })
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('token', data.token);
        onAuthSuccess(data.user);
        onClose();
      } else {
        setError(data.error);
      }
    } catch (err) {
      setError('Ошибка сервера');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative w-full max-w-md p-8 rounded-[40px] glass-card shadow-2xl"
          >
            <button onClick={onClose} className="absolute top-6 right-6 p-2 hover:bg-white/10 rounded-full transition-colors">
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-3xl font-bold mb-2">{isLogin ? 'С возвращением' : 'Создать аккаунт'}</h2>
            <p className="text-slate-400 mb-8">{isLogin ? 'Войдите, чтобы сохранять проекты' : 'Присоединяйтесь к ARDesign'}</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <input
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 rounded-2xl bg-white/5 border border-white/10 focus:border-accent outline-none transition-all"
                  required
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <input
                  type="password"
                  placeholder="Пароль"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 rounded-2xl bg-white/5 border border-white/10 focus:border-accent outline-none transition-all"
                  required
                />
              </div>

              {!isLogin && (
                <div className="flex gap-4 p-1 bg-white/5 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRole('buyer')}
                    className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${role === 'buyer' ? 'bg-accent text-white' : 'text-slate-400'}`}
                  >
                    Покупатель
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('seller')}
                    className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${role === 'seller' ? 'bg-accent text-white' : 'text-slate-400'}`}
                  >
                    Продавец
                  </button>
                </div>
              )}

              {error && <div className="text-red-400 text-sm font-medium">{error}</div>}

              <button type="submit" className="btn-primary w-full py-4 mt-4">
                {isLogin ? 'Войти' : 'Зарегистрироваться'}
              </button>
            </form>

            <div className="mt-8 text-center text-sm text-slate-400">
              {isLogin ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}
              <button onClick={() => setIsLogin(!isLogin)} className="ml-2 text-accent font-bold hover:underline">
                {isLogin ? 'Создать' : 'Войти'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
