import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { HelpCircle, WifiOff } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { CalendarTab } from './components/CalendarTab';
import { DashboardTab } from './components/DashboardTab';
import { MyProductsTab } from './components/MyProductsTab';
import { OrdersTab } from './components/OrdersTab';
import { ProductFormModal } from './components/ProductFormModal';
import { StockQuickSheet } from './components/StockQuickSheet';
import { TutorialModal, type TutorialTopicId } from './components/TutorialModal';
import { db, ensureDatabaseSeeded } from './db/database';
import type { AppTab, Product } from './types/models';
import { calculateProductMetrics } from './utils/inventory';

const ScannerTab = lazy(() =>
  import('./components/ScannerTab').then((m) => ({ default: m.ScannerTab }))
);

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [seeded, setSeeded] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [selectedPersonName, setSelectedPersonName] = useState<string>('');
  const [tutorialState, setTutorialState] = useState<{
    open: boolean;
    topic: TutorialTopicId;
  }>({ open: false, topic: 'overview' });

  const [quickEditProduct, setQuickEditProduct] = useState<Product | null>(null);
  const [formModalState, setFormModalState] = useState<{
    open: boolean;
    product?: Product | null;
    prefilledBarcode?: string;
  }>({ open: false });

  useEffect(() => {
    void ensureDatabaseSeeded().then(() => setSeeded(true));
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const products = useLiveQuery(() => db.products.toArray(), [], [] as Product[]);
  const schedules = useLiveQuery(() => db.schedules.toArray(), [], []);
  const orderHistory = useLiveQuery(
    () => db.orderHistory.orderBy('closedAt').reverse().toArray(),
    [],
    []
  );
  const lastBackupMeta = useLiveQuery(() => db.meta.get('lastBackupAt'), []);

  const { orderBadgeCount, criticalBadgeCount } = useMemo(() => {
    let orderBoxes = 0;
    let critical = 0;
    for (const p of products) {
      const m = calculateProductMetrics(p);
      orderBoxes += m.suggestedOrderBoxes;
      if (m.isCritical) critical++;
    }
    return { orderBadgeCount: orderBoxes, criticalBadgeCount: critical };
  }, [products]);

  const tabTitles: Record<AppTab, string> = {
    dashboard: 'Stock & Turnos',
    products: 'Mis Productos (Bodega)',
    scanner: 'Escáner Rápido',
    calendar: 'Malla de Turnos',
    orders: 'Pedido & Respaldo',
  };

  const defaultTopicByTab: Record<AppTab, TutorialTopicId> = {
    dashboard: 'overview',
    products: 'products',
    scanner: 'products',
    calendar: 'photo',
    orders: 'orders',
  };

  return (
    <div className="app-shell flex flex-col bg-slate-950 text-slate-100">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-900 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
            <h1 className="text-base font-extrabold tracking-tight text-white">
              {tabTitles[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setTutorialState({ open: true, topic: defaultTopicByTab[activeTab] })
              }
              className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-emerald-300 transition-colors hover:border-emerald-500/40"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Tutorial
            </button>

            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                isOnline
                  ? 'bg-slate-900 text-slate-400'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {!isOnline && <WifiOff className="h-3 w-3" />}
              {isOnline ? 'Local-First' : 'Offline'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-28 pt-4">
        {!seeded ? (
          <div className="py-16 text-center text-sm text-slate-400">
            Cargando base local...
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardTab
                products={products}
                schedules={schedules}
                lastBackupAt={lastBackupMeta?.value}
                onSelectProduct={(p) => setQuickEditProduct(p)}
                onOpenNewProduct={() =>
                  setFormModalState({ open: true, product: null, prefilledBarcode: '' })
                }
                onNavigateTab={setActiveTab}
                onInspectPersonSchedule={(name) => {
                  setSelectedPersonName(name);
                  setActiveTab('calendar');
                }}
                onOpenTutorial={(topic) => setTutorialState({ open: true, topic })}
              />
            )}

            {activeTab === 'products' && (
              <MyProductsTab
                products={products}
                onSelectPull={(p) => setQuickEditProduct(p)}
                onEditProduct={(p) =>
                  setFormModalState({ open: true, product: p, prefilledBarcode: '' })
                }
                onOpenNewProduct={() =>
                  setFormModalState({ open: true, product: null, prefilledBarcode: '' })
                }
                onNavigateTab={setActiveTab}
                onOpenTutorial={(topic) => setTutorialState({ open: true, topic })}
              />
            )}

            {activeTab === 'scanner' && (
              <div className="mx-auto max-w-lg">
                <Suspense
                  fallback={
                    <div className="rounded-3xl border border-slate-800 bg-slate-900 p-10 text-center text-sm text-slate-400">
                      Cargando módulo de cámara...
                    </div>
                  }
                >
                  <ScannerTab
                    isPaused={
                      Boolean(quickEditProduct) || formModalState.open || tutorialState.open
                    }
                    onProductFound={(p) => setQuickEditProduct(p)}
                    onProductMissing={(barcode) =>
                      setFormModalState({
                        open: true,
                        product: null,
                        prefilledBarcode: barcode,
                      })
                    }
                  />
                </Suspense>
              </div>
            )}

            {activeTab === 'calendar' && (
              <CalendarTab
                schedules={schedules}
                selectedEmployeeName={selectedPersonName}
                onSelectEmployeeName={setSelectedPersonName}
                onOpenTutorial={(topic) => setTutorialState({ open: true, topic })}
              />
            )}

            {activeTab === 'orders' && (
              <div className="mx-auto max-w-2xl">
                <OrdersTab
                  products={products}
                  orderHistory={orderHistory}
                  lastBackupAt={lastBackupMeta?.value}
                />
              </div>
            )}
          </>
        )}
      </main>

      {/* Bottom Tab Bar */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        orderBadgeCount={orderBadgeCount}
        criticalBadgeCount={criticalBadgeCount}
      />

      {/* Quick Stock Update Sheet */}
      {quickEditProduct && (
        <StockQuickSheet
          product={quickEditProduct}
          onClose={() => setQuickEditProduct(null)}
          onSaved={() => setQuickEditProduct(null)}
          onEditFull={(prod) => {
            setQuickEditProduct(null);
            setFormModalState({ open: true, product: prod });
          }}
        />
      )}

      {/* Create / Edit Full Product Modal */}
      {formModalState.open && (
        <ProductFormModal
          initialProduct={formModalState.product}
          prefilledBarcode={formModalState.prefilledBarcode}
          onClose={() => setFormModalState({ open: false })}
          onSaved={() => setFormModalState({ open: false })}
        />
      )}

      {/* On-Demand Tutorial Modal (only opens when user clicks Tutorial / Ayuda) */}
      {tutorialState.open && (
        <TutorialModal
          initialTopic={tutorialState.topic}
          onClose={() => setTutorialState((s) => ({ ...s, open: false }))}
          onNavigate={setActiveTab}
        />
      )}
    </div>
  );
}

export default App;
