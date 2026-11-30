import React, { useState, useEffect } from 'react';
import Sidebar from '../components/layout/Sidebar';
import Navbar from '../components/layout/Navbar';
import MainContent from '../components/layout/MainContent';
import { AlertLog } from '../types';
import { alertService } from '../services/alertService';
import { signalrService } from '../services/signalrService';

const AlertLogs: React.FC = () => {
  const [logs, setLogs] = useState<AlertLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    fetchLogs();
    // SignalR connection is now handled globally in App.tsx
  }, []);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const data = await alertService.getAlertLogs();
      setLogs(data);
    } catch (error) {
      console.error('Failed to fetch alert logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredLogs = logs.filter(log => 
    log.message.toLowerCase().includes(filter.toLowerCase()) ||
    log.sensorName.toLowerCase().includes(filter.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <div className="text-xl font-semibold text-slate-600">Memuat Log Alert...</div>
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
            <h1 className="text-3xl font-bold text-slate-800">Alert Logs</h1>
            <p className="text-slate-500">Riwayat peringatan suhu dan kelembapan dari seluruh sensor.</p>
          </header>

          <div className="mb-4">
            <input 
              type="text"
              placeholder="Cari berdasarkan pesan atau nama sensor..."
              className="w-full max-w-md p-2 border rounded-lg shadow-sm focus:ring-2 focus:ring-blue-500 outline-none"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b">
                <tr className="text-slate-700">
                  <th className="p-4 font-semibold">Waktu</th>
                  <th className="p-4 font-semibold">Sensor</th>
                  <th className="p-4 font-semibold">Pesan Alert</th>
                  <th className="p-4 font-semibold">Tipe</th>
                  <th className="p-4 font-semibold">Nilai</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.length > 0 ? (
                  filteredLogs.map((log, index) => (
                    <tr key={log.id || index} className="border-b last:border-0 hover:bg-slate-50">
                      <td className="p-4 text-sm text-slate-600">{new Date(log.timestamp).toLocaleString()}</td>
                      <td className="p-4 font-medium">{log.sensorName}</td>
                      <td className="p-4 text-slate-700">{log.message}</td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${
                          log.severity === 'CRITICAL' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                        }`}>
                          {log.severity}
                        </span>
                      </td>
                      <td className="p-4 font-mono text-sm">{log.value}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400">Tidak ada log yang ditemukan.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </MainContent>
      </div>
    </div>
  );
};

export default AlertLogs;
