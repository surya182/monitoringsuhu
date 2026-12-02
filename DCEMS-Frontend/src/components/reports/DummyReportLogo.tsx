import React from 'react';

interface DummyReportLogoProps {
  className?: string;
}

/**
 * Built-in dummy corporate logo used until replaced with a custom logo in Settings.
 */
const DummyReportLogo: React.FC<DummyReportLogoProps> = ({ className = '' }) => {
  return (
    <svg
      viewBox="0 0 180 56"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Logo Perusahaan (Dummy)"
    >
      {/* Emblem mark (3-petal / shield motif) */}
      <g transform="translate(52, 2)">
        <path
          d="M12 18 C12 8, 22 4, 28 10 C22 14, 18 18, 18 23 Z"
          fill="#0f5ea8"
        />
        <path
          d="M28 2 C34 4, 38 11, 34 21 C30 16, 26 11, 28 2 Z"
          fill="#2d8a4e"
        />
        <path
          d="M44 10 C48 14, 46 21, 38 23 C40 18, 41 13, 44 10 Z"
          fill="#d4a017"
        />
      </g>

      {/* Dummy Brand Wordmark */}
      <text
        x="90"
        y="42"
        textAnchor="middle"
        fontFamily="Calibri, 'Segoe UI', Arial, sans-serif"
        fontSize="21"
        fontWeight="800"
        letterSpacing="0.8"
        fill="#0f4c81"
      >
        DCEMS
      </text>
      <text
        x="90"
        y="53"
        textAnchor="middle"
        fontFamily="Calibri, 'Segoe UI', Arial, sans-serif"
        fontSize="7.5"
        fontWeight="600"
        letterSpacing="1.6"
        fill="#64748b"
      >
        DUMMY LOGO
      </text>
    </svg>
  );
};

export default DummyReportLogo;
