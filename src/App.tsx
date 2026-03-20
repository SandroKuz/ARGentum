import { useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { ScanningScreen } from './components/ScanningScreen';
import { ARScreen } from './components/ARScreen';
import { Product } from './types';

type Screen = 'home' | 'scanning' | 'ar';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [product, setProduct] = useState<Product | null>(null);

  const handleScanReady = (p: Product) => {
    setProduct(p);
    setScreen('ar');
  };

  return (
    <div style={{ width: '100%', height: '100%' }}>
      {screen === 'home' && (
        <HomeScreen onScan={() => setScreen('scanning')} />
      )}
      {screen === 'scanning' && (
        <ScanningScreen
          onReady={handleScanReady}
          onBack={() => setScreen('home')}
        />
      )}
      {screen === 'ar' && product && (
        <ARScreen
          product={product}
          onRefresh={() => setScreen('scanning')}
          onBack={() => setScreen('home')}
        />
      )}
    </div>
  );
}
