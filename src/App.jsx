import { lazy, Suspense, useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Toaster } from '@/components/ui/toaster';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClientInstance } from '@/lib/query-client';
import { restoreReadCache, subscribeReadCache } from '@/lib/offline-read-cache';
import {
  BrowserRouter as Router,
  Route,
  Routes,
  Navigate,
  useLocation,
} from 'react-router-dom';

import PageNotFound from './lib/PageNotFound';
import { useAuth } from '@/lib/AuthContext';
import AppLayout from '@/components/layout/AppLayout';
import Logo from '@/components/Logo';
import ErrorBoundary from '@/components/shared/ErrorBoundary';
import Onboarding from '@/pages/Onboarding';
import Auth from '@/pages/Auth';

// Keep primary navigation pages eager so the bottom/side nav feels instant.
import Dashboard from '@/pages/Dashboard';
import Plan from '@/pages/Plan';
import Transactions from '@/pages/Transactions';
import Accounts from '@/pages/Accounts';
import ManagePlan from '@/pages/ManagePlan';
import Settings from '@/pages/Settings';

import { useUserSettings } from '@/hooks/useBudgetData';
import AutoSweepPrompt from '@/components/AutoSweepPrompt';

// Lazy-load secondary pages that are opened less often.
const InstitutionManager = lazy(() => import('@/pages/InstitutionManager'));
const PayeesPage = lazy(() => import('@/components/transactions/PayeeManager').then(m=>({default:m.PayeeManager})));
const AddTransaction = lazy(() => import('@/pages/AddTransaction'));

const AddAccount = lazy(() => import('@/pages/AddAccount'));

const LoadingScreen = () => (
  <div className="app-page-surface fixed inset-0 flex items-center justify-center p-6">
    <div className="flex flex-col items-center text-center">
      <Logo size={64} priority />
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">Cero</h1>
      <p className="mt-1 text-sm font-medium text-muted-foreground">Zero-Based Budgeting</p>
      <div className="mt-6 h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" />
    </div>
  </div>
);

const OfflineColdStart = ({ onRetry }) => {
  useEffect(() => {
    const handleOnline = () => onRetry();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [onRetry]);

  return (
    <div
      data-cero-offline-cold-start
      className="app-page-surface fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto px-6 py-[calc(2rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]"
    >
      <div className="flex w-full max-w-sm flex-col items-center text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-muted/70">
          <svg viewBox="0 0 64 64" className="h-12 w-12 text-muted-foreground" aria-hidden="true">
            <path d="M12 25c12-11 28-11 40 0M19 34c8-7 18-7 26 0M27 43c3-3 7-3 10 0" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
            <path d="M14 13l36 38" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" className="text-destructive" />
          </svg>
        </div>

        <Logo size={52} priority className="mt-8" />
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground">Cero</h1>
        <p className="mt-1 text-sm font-medium text-muted-foreground">Zero-Based Budgeting</p>

        <h2 className="mt-10 text-3xl font-bold tracking-tight text-foreground">You're offline</h2>
        <p className="mt-3 max-w-xs text-sm leading-6 text-muted-foreground">
          Connect to the internet to load your Cero data. Your financial information hasn't been changed.
        </p>

        <div className="mt-8 w-full rounded-2xl border border-border bg-card/70 p-5 text-left shadow-sm">
          <p className="text-sm font-semibold text-foreground">Your data is safe</p>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            Cero will load your latest accounts, transactions and budget when you're back online.
          </p>
        </div>

        <button
          type="button"
          className="mt-6 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-sm"
          onClick={onRetry}
        >
          Try again
        </button>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          We'll automatically continue when your connection returns.
        </p>
      </div>
    </div>
  );
};

const RouteLoadingState = () => (
  <div className="flex min-h-[50vh] items-center justify-center p-6">
    <div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" />
  </div>
);

const LazyPage = ({ children }) => (
  <ErrorBoundary><Suspense fallback={<RouteLoadingState />}>
    {children}
  </Suspense></ErrorBoundary>
);

const AuthenticatedApp = () => {
  const { isLoadingAuth, isAuthenticated, session } = useAuth();
  const location = useLocation();
  const [cacheRestored, setCacheRestored] = useState(false);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setCacheRestored(false);
      return undefined;
    }

    let active = true;
    let unsubscribe = () => {};

    restoreReadCache(queryClientInstance, userId).finally(() => {
      if (!active) return;
      setCacheRestored(true);
      unsubscribe = subscribeReadCache(queryClientInstance, userId);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [session?.user?.id]);

  const {
    data: userSettings,
    isFetched: settingsFetched,
    isError: settingsError,
    refetch: refetchSettings,
  } = useUserSettings();


  if (isLoadingAuth) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<Auth />} />
        <Route path="/signup" element={<Auth />} />
        <Route path="*" element={<Auth />} />
      </Routes>
    );
  }

  if (!cacheRestored && isAuthenticated) {
    return <LoadingScreen />;
  }

  if (!settingsFetched) {
    if (!navigator.onLine) {
      return <OfflineColdStart onRetry={() => refetchSettings()} />;
    }
    return <LoadingScreen />;
  }

  if (settingsError) {
    if (!navigator.onLine) {
      return <OfflineColdStart onRetry={() => refetchSettings()} />;
    }
    return (
      <div className="app-page-surface fixed inset-0 flex items-center justify-center p-6">
        <div className="flex max-w-sm flex-col items-center text-center">
          <Logo size={64} priority />
          <h1 className="mt-4 text-xl font-semibold text-foreground">
            Couldn't load your settings
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Check your connection and try again. Your Cero data has not been changed.
          </p>
          <button
            type="button"
            className="mt-6 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            onClick={() => refetchSettings()}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const onboardingComplete = userSettings?.onboarding_complete === true;
  const isOnboardingRoute = location.pathname === '/onboarding';

  if (!onboardingComplete && !isOnboardingRoute) {
    return <Navigate to="/onboarding" replace />;
  }

  if (onboardingComplete && isOnboardingRoute) {
    return <Navigate to="/" replace />;
  }

  // Route forms are overlays: keep the originating page mounted beneath them.
  const isAccountSheet = location.pathname === '/add-account' || /^\/accounts\/[^/]+\/edit$/.test(location.pathname);
  const isTransactionSheet = location.pathname === '/add-transaction' || /^\/transactions\/[^/]+\/edit$/.test(location.pathname);
  const isRouteSheet = isAccountSheet || isTransactionSheet;
  const backgroundLocation = isRouteSheet
    ? (location.state?.backgroundLocation || { pathname: isAccountSheet ? '/accounts' : '/transactions', search: '', hash: '', state: null, key: 'sheet-background' })
    : location;

  return (
    <>
    <Routes location={backgroundLocation}>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/signup" element={<Navigate to="/" replace />} />
      <Route path="/onboarding" element={<Onboarding />} />

      <Route element={<AppLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/plan" element={<Plan />} />
        <Route
          path="/edit-plan"
          element={<Navigate to="/plan" replace />}
        />
        <Route path="/transactions" element={<Transactions />} />
        <Route path="/accounts" element={<Accounts />} />
        <Route path="/manage-plan" element={<ManagePlan />} />
        <Route path="/settings/recurring" element={<ManagePlan />} />
        <Route path="/settings/goals" element={<ManagePlan />} />

        <Route path="/add-transaction" element={<LazyPage><AddTransaction /></LazyPage>} />
        <Route path="/transactions/:id/edit" element={<LazyPage><AddTransaction /></LazyPage>} />
        <Route path="/accounts/:id" element={<Navigate to="/accounts" replace />} />
        <Route path="/add-account" element={<LazyPage><AddAccount /></LazyPage>} />
        <Route path="/accounts/:id/edit" element={<LazyPage><AddAccount /></LazyPage>} />
        <Route
          path="/categories"
          element={<Navigate to="/manage-plan?tab=categories" replace />}
        />
        <Route path="/settings" element={<Settings />} />
        <Route path="/settings/institutions" element={<LazyPage><InstitutionManager /></LazyPage>} />
        <Route path="/settings/payees" element={<LazyPage><PayeesPage /></LazyPage>} />
        <Route path="/settings/payees/:payeeId" element={<LazyPage><PayeesPage /></LazyPage>} />
        <Route
          path="/reflect"
          element={<Navigate to="/?tab=reflect" replace />}
        />
      </Route>

      <Route path="*" element={<PageNotFound />} />
    </Routes>
    {isRouteSheet && (
      <Routes>
        <Route path="/add-transaction" element={<LazyPage><AddTransaction /></LazyPage>} />
        <Route path="/transactions/:id/edit" element={<LazyPage><AddTransaction /></LazyPage>} />
        <Route path="/add-account" element={<LazyPage><AddAccount /></LazyPage>} />
        <Route path="/accounts/:id/edit" element={<LazyPage><AddAccount /></LazyPage>} />
      </Routes>
    )}
    </>
  );
};

function ConnectionStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [offlineWarning, setOfflineWarning] = useState(false);
  const [updateRegistration, setUpdateRegistration] = useState(null);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      setOfflineWarning(false);
      queryClientInstance.invalidateQueries();
    };
    const handleOffline = () => setOnline(false);
    const handleUpdate = (event) => setUpdateRegistration(event.detail?.registration || null);
    const showOfflineWarning = () => setOfflineWarning(true);

    const guardOfflineAction = (event) => {
      if (navigator.onLine) return;

      const target = event.target instanceof Element ? event.target.closest('a,button') : null;
      if (!target) return;

      const href = target.getAttribute('href') || '';
      const label = [
        target.getAttribute('aria-label'),
        target.getAttribute('title'),
        target.textContent,
      ].filter(Boolean).join(' ').trim();

      const guardedRoute =
        href === '/add-transaction' ||
        href === '/add-account' ||
        /^\/transactions\/[^/]+\/edit$/.test(href) ||
        /^\/accounts\/[^/]+\/edit$/.test(href);

      const guardedAction = /^(add|create|save|delete|remove|edit|post|pay|contribute|copy|receive|skip|confirm|archive|pause|resume|reset|restore)\b/i.test(label);

      if (!guardedRoute && !guardedAction) return;

      event.preventDefault();
      event.stopPropagation();
      setOfflineWarning(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('cero:pwa-update', handleUpdate);
    window.addEventListener('cero:offline-write-blocked', showOfflineWarning);
    document.addEventListener('click', guardOfflineAction, true);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('cero:pwa-update', handleUpdate);
      window.removeEventListener('cero:offline-write-blocked', showOfflineWarning);
      document.removeEventListener('click', guardOfflineAction, true);
    };
  }, []);

  useEffect(() => {
    if (!offlineWarning) return undefined;
    const timer = window.setTimeout(() => setOfflineWarning(false), 5000);
    return () => window.clearTimeout(timer);
  }, [offlineWarning]);

  const applyUpdate = () => {
    const worker = updateRegistration?.waiting;
    if (!worker) return;

    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
    worker.postMessage({ type: 'SKIP_WAITING' });
  };

  if (!offlineWarning && (!online || !updateRegistration)) return null;

  return (
    <>
      {offlineWarning && (
        <div
          className="fixed left-4 right-4 top-[calc(env(safe-area-inset-top)+4.75rem)] z-[120] mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-border/70 bg-background/85 px-4 py-4 text-foreground shadow-lg backdrop-blur-md"
          role="alert"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm leading-5">
            The Internet connection appears to be offline.
          </p>
          <button
            type="button"
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
            onClick={() => setOfflineWarning(false)}
            aria-label="Dismiss offline warning"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {online && updateRegistration && (
        <div className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+0.5rem)] z-[100] flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-background/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-md backdrop-blur">
          <span>A new Cero version is ready</span>
          <button type="button" className="font-semibold text-primary" onClick={applyUpdate}>
            Update
          </button>
        </div>
      )}
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClientInstance}>
      <Router>
        <AuthenticatedApp />
      </Router>

      <AutoSweepPrompt />
      <ConnectionStatus />
      <Toaster />
    </QueryClientProvider>
  );
}

export default App;
