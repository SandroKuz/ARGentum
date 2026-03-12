import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Box, Smartphone, Zap } from 'lucide-react';

export default function Hero() {
  return (
    <section className="relative pt-32 pb-20 overflow-hidden">
      {/* Background Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full -z-10">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-accent/20 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-secondary/10 blur-[120px] rounded-full" />
      </div>

      <div className="container mx-auto px-6">
        <div className="max-w-4xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="inline-block px-4 py-1.5 mb-6 rounded-full glass text-accent text-sm font-semibold tracking-wide">
              Будущее ритейла уже здесь
            </span>
            <h1 className="text-5xl md:text-7xl font-bold mb-8 tracking-tight leading-tight">
              Дизайн всего через <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent to-secondary">
                Дополненную Реальность
              </span>
            </h1>
            <p className="text-xl text-slate-400 mb-10 max-w-2xl mx-auto leading-relaxed">
              Универсальная платформа для примерки мебели, лестниц, ковров и декора. 
              WebAR без приложений — мгновенно в вашем пространстве.
            </p>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button className="btn-primary w-full sm:w-auto group">
                Запустить проект
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
              <button className="btn-secondary w-full sm:w-auto">
                Смотреть кейсы
              </button>
            </div>

            {/* Trust Stats */}
            <div className="mt-16 flex flex-wrap justify-center gap-8 md:gap-16 opacity-60">
              <div className="text-center">
                <div className="text-2xl font-bold text-white">99.8%</div>
                <div className="text-xs uppercase tracking-widest">Точность AR</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-white">0.4с</div>
                <div className="text-xs uppercase tracking-widest">Загрузка</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-white">500+</div>
                <div className="text-xs uppercase tracking-widest">Брендов СНГ</div>
              </div>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3, duration: 0.8 }}
            className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-8"
          >
            {[
              { icon: Smartphone, title: "Без приложений", desc: "Работает прямо в браузере Safari и Chrome" },
              { icon: Zap, title: "AI Генерация", desc: "Создаем 3D модель по одной фотографии" },
              { icon: Box, title: "SDK Интеграция", desc: "Одна строчка кода для вашего сайта" }
            ].map((feature, i) => (
              <div key={i} className="p-8 rounded-3xl glass text-left hover:border-accent/50 transition-colors">
                <feature.icon className="w-10 h-10 text-accent mb-4" />
                <h3 className="text-xl font-bold mb-2">{feature.title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{feature.desc}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
