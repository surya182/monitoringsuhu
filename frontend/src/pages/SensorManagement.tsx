import React, { useState, useEffect } from 'react';
import Sidebar from '../components/layout/Sidebar';
import Navbar from '../components/layout/Navbar';
import MainContent from '../components/layout/MainContent';
import { Sensor } from '../types';
import { sensorService } from '../services/sensorService';

const SensorManagement: React.FC = () => {
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [availablePorts, setAvailablePorts] = useState<string[]>([]);
  
  // State untuk form sensor baru/edit
  const [currentSensor, setCurrentSensor] = useState<Omit<Sensor, 'id' | 'createdAt'>>({
    name: '',
    serialPort: '',
    baudRate: 9600,
    location: '',
    tempThreshold: 30,
    humidityThreshold: 70,
    isActive: true,
  });

  useEffect(() => {
    fetchSensors();
    // Simulasi fetch port COM tersedia (di produksi, ini akan memanggil API /api/ports)
    setAvailablePorts(['COM1', 'COM2', 'COM3', 'COM4', 'COM5']);
  }, []);

  const fetchSensors = async () => {
    setLoading(true);
    try {
      const data = await sensorService.getSensors();
      setSensors(data);
    } catch (error) {
      console.error('Failed to fetch sensors:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (currentSensor.id) {
        await sensorService.updateSensor(currentSensor.id, currentSensor);
      } else {
        await sensorService.createSensor(currentSensor);
      }
      setIsModalOpen(false);
      fetchSensors();
      setCurrentSensor({
        name: '',
        serialPort: '',
        baudRate: 9600,
        location: '',
        tempThreshold: 30,
        humidityThreshold: 70,
        isActive: true,
      });
    } catch (error) {
      alert('Gagal menyimpan sensor');
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus sensor ini?')) {
      await sensorService.deleteSensor(id);
      fetchSensors();
    }
  };

  if (loading) return <div className="p-10">Memuat data...</div>;

  return (
    <div className="flex">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <Navbar />
        <MainContent>
          <header className="mb-8 flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-slate-800">Manajemen Sensor</h1>
              <p className="text-slate-500">Konfigurasi dan kelola perangkat sensor Anda.</p>
            </div>
            <button 
              onClick={() => setIsModalOpen(true)}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
            >
              + Tambah Sensor
            </button>
          </header>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="p-4 font-semibold text-slate-700">Nama Sensor</th>
                  <th className="p-4 font-semibold text-slate-700">Lokasi</th>
                  <th className="p-4 font-semibold text-slate-700">Port</th>
                  <th className="p-4 font-semibold text-slate-700">Status</th>
                  <th className="p-4 font-semibold text-slate-700">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {sensors.map((s) => (
                  <tr key={s.id} className="border-b last:border-0 hover:bg-slate-50">
                    <td className="p-4 font-medium">{s.name}</td>
                    <td className="p-4 text-slate-600">{s.location}</td>
                    <td className="p-4 text-slate-600">{s.serialPort}</td>
                    <td className="p-4">
                      <span className={`px-2 py-1 rounded text-xs font-bold ${s.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {s.isActive ? 'ONLINE' : 'OFFLINE'}
                      </span>
                    </td>
                    <td className="p-4">
                      <button 
                        onClick={() => {
                          setCurrentSensor({ ...s, id: s.id });
                          setIsModalOpen(true);
                        }}
                        className="text-blue-600 hover:underline mr-3"
                      >
                        Edit
                      </button>
                      <button 
                        onClick={() => handleDelete(s.id)}
                        className="text-red-600 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Modal Form */}
          {isModalOpen && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-xl p-8 max-w-md w-full shadow-2xl">
                <h2 className="text-2xl font-bold mb-6">{currentSensor.id ? 'Edit Sensor' : 'Tambah Sensor'}</h2>
                <form onSubmit={handleSave} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Nama Sensor</label>
                    <input 
                      required
                      className="w-full border p-2 rounded"
                      value={currentSensor.name}
                      onChange={e => setCurrentSensor({...currentSensor, name: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Lokasi</label>
                    <input 
                      required
                      className="w-full border p-2 rounded"
                      value={currentSensor.location}
                      onChange={e => setCurrentSensor({...currentSensor, location: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Port COM (Dinamis)</label>
                    <select 
                      className="w-full border p-2 rounded"
                      value={currentSensor.serialPort}
                      onChange={e => setCurrentSensor({...currentSensor, serialPort: e.target.value})}
                    >
                      <option value="">Pilih Port...</option>
                      {availablePorts.map(port => <option key={port} value={port}>{port}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">Baud Rate</label>
                      <input 
                        type="number"
                        className="w-full border p-2 rounded"
                        value={currentSensor.baudRate}
                        onChange={e => setCurrentSensor({...currentSensor, baudRate: parseInt(e.target.value)})}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Status</label>
                      <select 
                        className="w-full border p-2 rounded"
                        value={currentSensor.isActive ? 'true' : 'false'}
                        onChange={e => setCurrentSensor({...currentSensor, isActive: e.target.value === 'true'})}
                      >
                        <option value="true">Online</option>
                        <option value="false">Offline</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-4">
                    <button 
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 border rounded-lg"
                    >
                      Batal
                    </button>
                    <button 
                      type="submit"
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg"
                    >
                      Simpan
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </MainContent>
      </div>
    </div>
  );
};

export default SensorManagement;
