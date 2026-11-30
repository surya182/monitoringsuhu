import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ReadingUpdate } from '../../types';
import { signalRService } from '../../services/signalrService';

interface RealtimeChartProps {
  sensorId: string;
  sensorName: string;
}

const RealtimeChart: React.FC<RealtimeChartProps> = ({ sensorId, sensorName }) => {
  const [data, setData] = useState<ReadingUpdate[]>([]);

  useEffect(() => {
    // Inisialisasi SignalR jika belum
    signalRService.init();

    // Update data saat ada pembaharuan dari SignalR
    signalRService.onReadingUpdate = (update: ReadingUpdate) => {
      if (update.sensorId === sensorId) {
        setData((prevData) => {
          const newData = [...prevData, {
            timestamp: new Date().toLocaleTimeString(),
            temp: update.temp,
            hum: update.hum
          }];
          // Simpan 20 data terakhir saja agar chart tidak terlalu penuh
          return newData.slice(-20);
        });
      }
    };

    return () => {
      signalRService.disconnect();
    };
  }, [sensorId]);

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
      <div className="mb-4">
        <h3 className="text-lg font-bold text-slate-800">{sensorName}</h3>
        <p className="text-sm text-slate-500">Real-time Temperature & Humidity</p>
      </div>
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="timestamp" stroke="#94a3b8" fontSize={12} />
            <YAxis stroke="#94a3b8" fontSize={12} />
            <Tooltip 
              contentStyle={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
            />
            <Line 
              type="monotone" 
              dataKey="temp" 
              stroke="#ef4444" 
              strokeWidth={2} 
              dot={false} 
              animationDuration={300}
            />
            <Line 
              type="monotone" 
              dataKey="hum" 
              stroke="#3b82f6" 
              strokeWidth={2} 
              dot={false} 
              animationDuration={300}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default RealtimeChart;
