import React, { useState, useEffect } from 'react';
import Sidebar from '../components/layout/Sidebar';
import Navbar from '../components/layout/Navbar';
import MainContent from '../components/layout/MainContent';
import RealtimeChart from '../components/dashboard/RealtimeChart';
import { Sensor } from '../types';
import { sensorService } from '../services/sensorService';
import { signalrService } from '../services/signalrService';

const Dashboard: React.FC = () => {
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSensors = async () => {
      try {
        const data = await sensorService.getSensors();
        setSensors(data);
      } catch (error) {
        console.error('Failed to fetch sensors:', error);
        // Dummy data jika API offline
        setSensors([
          { id: '1', name: 'Sensor Ruang Server', serialPort: 'COM1', baudRate: 9600, location: 'Server Room', tempThreshold: 30, humidityThreshold: 70, isActive: true },
          { id: '2', name: 'Sensor Gudang A', serialPort: 'COM2', baudRate: 9600, location: 'Warehouse A', tempThreshold: 40, humidityThreshold: 80, isActive: true },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchSensors();

    // Integrasi SignalR untuk update data real-time
    const handleRealtimeData = (data: any) => {
      setSensors((prevSensors) => {
        return prevSensors.map((s) => {
          if (s.id === data.sensorId) {
            return {
              ...s,
              currentTemp: data.temperature,
              currentHumidity: data.humidity,
            };
          }
          return s;
        });
      });
    };

    signalrService.connectSensorHub(handleRealtimeData);

    return () => {
      // Cleanup koneksi jika perlu (tergantung implementasi singleton service)
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <div className="text-xl font-semibold text-slate-600">Memuat Data...</div>
      </div>
    );
  }

  return (
    <div className="flex">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <Navbar />
        <MainContent>
          <header className="mb-8">
            <h1 className="text-3xl font-bold text-slate-800">Dashboard Monitoring</h1>
            <p className="text-slate-500">Pantau suhu dan kelembapan sensor secara real-time.</p>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sensors.map((sensor) => (
              <div key={sensor.id} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-bold text-lg text-slate-800">{sensor.name}</h3>
                    <p className="text-sm text-slate-500">{sensor.location} • {sensor.serialPort}</p>
                  </div>
                  <span className={`px-2 py-1 rounded text-xs font-bold ${sensor.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {sensor.isActive ? 'ONLINE' : 'OFFLINE'}
                  </span>
                </div>
                <RealtimeChart sensorId={sensor.id} sensorName={sensor.name} />
              </div>
            ))}
          </div>
        </MainContent>
      </div>
    </div>
  );
};

export default Dashboard;
