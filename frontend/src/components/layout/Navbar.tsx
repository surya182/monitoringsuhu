import React from 'react';

const Navbar = () => {
  return (
    <header className="bg-white border-b p-4 flex justify-between items-center shadow-sm">
      <h2 className="text-xl font-semibold text-slate-800">Monitoring Dashboard</h2>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></span>
          <span className="text-sm text-slate-600">System Online</span>
        </div>
        <div className="h-8 w-px bg-slate-200"></div>
        <span className="text-sm font-medium text-slate-700">Admin User</span>
      </div>
    </header>
  );
};

export default Navbar;
