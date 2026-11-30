import React from 'react';
import Sidebar from './layout/Sidebar';
import Navbar from './layout/Navbar';
import MainContent from './layout/MainContent';
import { signalrService } from '../services/signalrService';
import toast from 'react-hot-toast';

const App: React.FC = () => {
  useEffect(() => {
    // Global Listener untuk Alert
    const handleNewAlert = (newAlert: any) => {
      if (newAlert.severity === 'CRITICAL') {
        toast.error(`ALERT KRITIS: ${newAlert.message}`, {
          description: `Sensor: ${newAlert.sensorName} - Nilai: ${newAlert.value}`,
          position: 'top-right',
          duration: 5000,
          style: {
            background: '#ef4444',
            color: '#fff',
          }
        });
      } else {
        toast.warning(`Peringatan: ${newAlert.message}`, {
          description: `Sensor: ${newAlert.sensorName}`,
          position: 'top-right',
        });
      }
    };

    signalrService.connectAlertHub(handleNewAlert);

    return () => {
      // Cleanup logic if needed
    };
  }, []);

  return (
    <div className="flex h-screen bg-slate-50">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Navbar />
        <MainContent />
      </div>
    </div>
  );
};

export default App;
