import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Package, Link, Image, Tag } from 'lucide-react';
import { CATEGORIES } from '../types';

export default function UploadModal({ isOpen, onClose, onUpload }: { isOpen: boolean, onClose: () => void, onUpload: () => void }) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    model_url: '',
    thumbnail_url: '',
    price: '',
    category: 'doors'
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ ...formData, price: parseFloat(formData.price) })
      });
      if (res.ok) {
        onUpload();
        onClose();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-background/80 backdrop-blur-sm" />
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative w-full max-w-lg p-8 rounded-[40px] glass-card shadow-2xl">
            <h2 className="text-3xl font-bold mb-6 flex items-center gap-3">
              <Package className="text-accent" />
              Новый товар
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                placeholder="Название двери"
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                className="w-full px-6 py-4 rounded-2xl bg-white/5 border border-white/10 outline-none focus:border-accent"
                required
              />
              <textarea
                placeholder="Описание"
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
                className="w-full px-6 py-4 rounded-2xl bg-white/5 border border-white/10 outline-none focus:border-accent h-32"
                required
              />
              <div className="grid grid-cols-2 gap-4">
                <input
                  placeholder="URL GLB модели"
                  value={formData.model_url}
                  onChange={e => setFormData({...formData, model_url: e.target.value})}
                  className="w-full px-6 py-4 rounded-2xl bg-white/5 border border-white/10 outline-none focus:border-accent"
                  required
                />
                <select
                  value={formData.category}
                  onChange={e => setFormData({...formData, category: e.target.value})}
                  className="w-full px-6 py-4 rounded-2xl bg-white/5 border border-white/10 outline-none focus:border-accent text-slate-400"
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                  <option value="other">Другое</option>
                </select>
              </div>
              <input
                placeholder="Цена (BYN)"
                type="number"
                value={formData.price}
                onChange={e => setFormData({...formData, price: e.target.value})}
                className="w-full px-6 py-4 rounded-2xl bg-white/5 border border-white/10 outline-none focus:border-accent"
                required
              />
              <button type="submit" disabled={loading} className="btn-primary w-full py-4">
                {loading ? 'Загрузка...' : 'Опубликовать в каталоге'}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
