import React from 'react';

interface MainContentProps {
  children: React.ReactNode;
}

const MainContent: React.FC<MainContentProps> = ({ children }) => {
  return (
    <main className="print-shell-reset flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="print-shell-reset mx-auto w-full max-w-[1440px]">{children}</div>
    </main>
  );
};

export default MainContent;
