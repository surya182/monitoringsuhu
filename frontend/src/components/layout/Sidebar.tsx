import React from 'react';

const Sidebar = () => {
  const menuItems = [
    { name: 'Dashboard', path: '/' },
    { name: 'Manajemen Sensor', path: '/sensors' },
    { name: 'Log Alert', path: '/alerts' },
    { name: 'Pengaturan', path: '/settings' },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-white min-h-screen p-4">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-blue-400">DCEMS</h1>
        <p className="text-xs text-slate-400">Monitoring System</p>
      </div>
      <nav>
        <ul className="space-y-2">
          {menuItems.map((item) => (
            <li key={item.name}>
              <a 
                href={item.path} 
                className="block p-2 rounded hover:bg-slate-800 transition-colors"
              >
                {item.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
};

export default Sidebar;
