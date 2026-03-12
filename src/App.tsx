import React, { useEffect, useState } from 'react';
import Hero from './components/Hero';
import ARViewer from './components/ARViewer';
import AuthModal from './components/AuthModal';
import UploadModal from './components/UploadModal';
import { Product, User, CATEGORIES, CategoryId } from './types';
import { motion } from 'motion/react';
import { MessageCircle, LogOut, User as UserIcon, Plus, Loader2, Filter } from 'lucide-react';

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');

  const fetchProducts = (category: string = 'all') => {
    setLoading(true);
    const url = category === 'all' ? '/api/products' : `/api/products?category=${category}`;
    fetch(url)
      .then(res => res.json())
      .then(data => {
        setProducts(data);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchProducts(selectedCategory);
  }, [selectedCategory]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <div className="min-h-screen bg-background selection:bg-accent/30">
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} onAuthSuccess={setUser} />
      <UploadModal isOpen={isUploadOpen} onClose={() => setIsUploadOpen(false)} onUpload={fetchProducts} />

      {/* Navbar */}
      <nav className="fixed top-0 w-full z-50 glass border-b-0">
        <div className="container mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-accent rounded-2xl flex items-center justify-center font-black text-white text-xl shadow-lg shadow-accent/20">D</div>
            <span className="text-2xl font-black tracking-tighter">DesignAR</span>
          </div>
          
          <div className="hidden md:flex items-center gap-8 text-sm font-bold text-slate-400">
            <a href="#catalog" className="hover:text-white transition-colors">Каталог</a>
            
            {user ? (
              <div className="flex items-center gap-4 pl-4 border-l border-white/10">
                {user.role === 'seller' && (
                  <button 
                    onClick={() => setIsUploadOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-secondary/20 text-secondary rounded-xl hover:bg-secondary/30 transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    Загрузить
                  </button>
                )}
                <div className="flex items-center gap-2 text-white">
                  <UserIcon className="w-4 h-4 text-accent" />
                  {user.email.split('@')[0]}
                </div>
                <button onClick={handleLogout} className="p-2 hover:bg-red-500/10 text-red-400 rounded-xl transition-all">
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button onClick={() => setIsAuthOpen(true)} className="px-6 py-2.5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-white font-bold">
                Войти
              </button>
            )}
          </div>
        </div>
      </nav>

      <main>
        <Hero />

        {/* Product Demo Section */}
        <section id="catalog" className="py-24 bg-white/[0.02]">
          <div className="container mx-auto px-6">
            <div className="flex flex-col lg:flex-row items-start gap-16">
              <div className="flex-1 sticky top-32">
                <h2 className="text-5xl font-bold mb-6">Каталог моделей</h2>
                <p className="text-slate-400 text-xl mb-8 leading-relaxed max-w-xl">
                  Выберите модель, настройте материалы и примерьте её в своём пространстве за один клик.
                </p>

                <div className="flex flex-wrap gap-3 mb-12">
                  <button
                    onClick={() => setSelectedCategory('all')}
                    className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${
                      selectedCategory === 'all' 
                      ? 'bg-accent text-white shadow-lg shadow-accent/20' 
                      : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    Все объекты
                  </button>
                  {/* Future categories can be mapped here from CATEGORIES constant */}
                  {/* This section is ready for expansion */}
                </div>
                
                {loading ? (
                  <div className="flex items-center gap-3 text-accent font-bold">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    Загрузка коллекции...
                  </div>
                ) : (
                  <div className="space-y-8">
                    {products.map(product => (
                      <motion.div 
                        key={product.id} 
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        className="p-8 rounded-[40px] glass-card border-accent/10 hover:border-accent/30 transition-all group"
                      >
                        <div className="flex justify-between items-start mb-4">
                          <h3 className="text-3xl font-bold group-hover:text-accent transition-colors">{product.name}</h3>
                          <div className="text-2xl font-bold text-white">{product.price} <span className="text-sm text-slate-500">BYN</span></div>
                        </div>
                        <p className="text-slate-400 mb-8 text-lg leading-relaxed">{product.description}</p>
                        
                        <div className="grid grid-cols-2 gap-4">
                          <div className="p-4 rounded-2xl glass text-sm">
                            <div className="text-slate-500 mb-1">Материал</div>
                            <div className="font-bold">Массив / Шпон</div>
                          </div>
                          <div className="p-4 rounded-2xl glass text-sm">
                            <div className="text-slate-500 mb-1">Срок</div>
                            <div className="font-bold">от 14 дней</div>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
              
              <div className="flex-1 w-full lg:sticky lg:top-32">
                {!loading && products[0] && (
                  <ARViewer product={products[0]} />
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Floating Contact Widget */}
      <a 
        href="https://t.me/ardesign_support" 
        target="_blank" 
        rel="noreferrer"
        className="fixed bottom-8 right-8 z-[100] w-16 h-16 bg-[#229ED9] rounded-2xl shadow-2xl shadow-[#229ED9]/40 flex items-center justify-center hover:scale-110 active:scale-95 transition-all group"
      >
        <MessageCircle className="w-8 h-8 text-white fill-white/20" />
        <div className="absolute right-full mr-4 px-4 py-2 bg-white text-background rounded-xl text-sm font-bold whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-xl">
          Есть вопросы? Пишите!
        </div>
      </a>

      {/* Footer */}
      <footer className="py-12 border-t border-white/5">
        <div className="container mx-auto px-6 text-center text-slate-500 text-sm">
          <p>© 2026 DesignAR. Сделано с любовью для будущего ритейла.</p>
        </div>
      </footer>
    </div>
  );
}
