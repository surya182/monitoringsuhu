import React from 'react';

const MainContent = ({ children }: React.ReactNode) => {
  return (
    <main className="flex-1 p-6 bg-slate-50 min-h-screen">
      {children}
    </main>
  );
};

export default MainContent;
