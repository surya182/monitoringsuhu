import React, { useCallback, useEffect, useState } from 'react';
import MainContent from './components/layout/MainContent';
import Navbar from './components/layout/Navbar';
import Sidebar from './components/layout/Sidebar';
import { ToastProvider, useToast } from './context/ToastContext';
import AlertLogs from './pages/AlertLogs';
import AdminDataMaintenance from './pages/AdminDataMaintenance';
import ConfigSettings, { type SettingsTab } from './pages/ConfigSettings';
import Dashboard from './pages/Dashboard';
import Reports from './pages/Reports';
import SensorData from './pages/SensorData';
import SensorManagement from './pages/SensorManagement';
import { alertService } from './services/alertService';
import { signalrService } from './services/signalrService';
import type { AlertLog, RoutePath } from './types';

function resolveRoute(pathname: string): RoutePath {
  if (pathname === '/sensor-data') return '/sensor-data';
  if (pathname === '/sensors') return '/sensors';
  if (pathname === '/alerts') return '/alerts';
  if (pathname === '/reports') return '/reports';
  if (pathname === '/admin') return '/admin';
  if (pathname === '/settings') return '/settings';
  return '/';
}

const AppShell: React.FC = () => {
  const { pushToast } = useToast();
  const [currentPath, setCurrentPath] = useState<RoutePath>(() =>
    resolveRoute(window.location.pathname)
  );
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('serial');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [alerts, setAlerts] = useState<AlertLog[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(true);

  const navigate = useCallback((path: RoutePath) => {
    setCurrentPath(path);
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
  }, []);

  const openReportSettings = useCallback(() => {
    setSettingsTab('report');
    navigate('/settings');
  }, [navigate]);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(resolveRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadAlerts = useCallback(async () => {
    setAlertsLoading(true);
    const { data } = await alertService.getAlertLogs();
    setAlerts(data);
    setAlertsLoading(false);
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  useEffect(() => {
    const unsubStatus = signalrService.subscribeStatus(setIsLiveConnected);
    const unsubAlerts = signalrService.subscribeAlerts((newAlert) => {
      setAlerts((prev) => [newAlert, ...prev]);
      pushToast({
        variant: newAlert.severity === 'CRITICAL' ? 'error' : 'warning',
        title:
          newAlert.severity === 'CRITICAL'
            ? `Alert Kritis: ${newAlert.sensorName}`
            : `Peringatan: ${newAlert.sensorName}`,
        description: newAlert.message,
      });
    });

    void signalrService.connect();

    return () => {
      unsubStatus();
      unsubAlerts();
    };
  }, [pushToast]);

  const urgentAlertCount = alerts.filter(
    (a) => a.severity === 'CRITICAL' || a.severity === 'WARNING'
  ).length;

  return (
    <div className="print-shell-reset flex h-screen w-full overflow-hidden bg-[#f6f8fc]">
      <Sidebar
        currentPath={currentPath}
        onNavigate={navigate}
        alertCount={urgentAlertCount}
        isLiveConnected={isLiveConnected}
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      <div className="print-shell-reset flex min-w-0 flex-1 flex-col overflow-hidden">
        <Navbar
          currentPath={currentPath}
          alertCount={urgentAlertCount}
          isLiveConnected={isLiveConnected}
          onNavigate={navigate}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        <MainContent>
          {currentPath === '/' && (
            <Dashboard
              alertCount={urgentAlertCount}
              isLiveConnected={isLiveConnected}
              onNavigate={navigate}
            />
          )}
          {currentPath === '/sensor-data' && (
            <SensorData isLiveConnected={isLiveConnected} />
          )}
          {currentPath === '/sensors' && <SensorManagement />}
          {currentPath === '/alerts' && (
            <AlertLogs
              alerts={alerts}
              loading={alertsLoading}
              onRefresh={() => void loadAlerts()}
            />
          )}
          {currentPath === '/reports' && (
            <Reports onOpenReportSettings={openReportSettings} />
          )}
          {currentPath === '/admin' && (
            <AdminDataMaintenance onOpenReports={() => navigate('/reports')} />
          )}
          {currentPath === '/settings' && (
            <ConfigSettings key={settingsTab} initialTab={settingsTab} />
          )}
        </MainContent>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
};

export default App;
