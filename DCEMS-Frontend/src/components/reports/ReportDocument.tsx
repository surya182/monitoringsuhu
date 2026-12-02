import React from 'react';
import type { MonthlyReportRow, ReportSettings } from '../../types';
import DummyReportLogo from './DummyReportLogo';

interface ReportDocumentProps {
  settings: ReportSettings;
  rows: MonthlyReportRow[];
}

/**
 * Renders the main title with the word "SERVER" italicized, matching the reference PDF.
 */
function renderFormattedTitle(title: string): React.ReactNode {
  const parts = title.split(/(SERVER)/i);
  return parts.map((part, idx) =>
    part.toUpperCase() === 'SERVER' ? (
      <em key={idx} style={{ fontStyle: 'italic' }}>
        {part}
      </em>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

/**
 * Dynamically tunes table typography and row padding so the entire report
 * (header, title, up to 31+ rows, signatories, outer border, and footer tagline)
 * fits cleanly on ONE single A4 portrait page (210mm x 297mm).
 */
function getTableDensity(rowCount: number): {
  fontSize: string;
  headerFontSize: string;
  cellPaddingY: string;
  lineHeight: number;
} {
  if (rowCount <= 24) {
    return {
      fontSize: '9.2pt',
      headerFontSize: '9.2pt',
      cellPaddingY: '2.8px',
      lineHeight: 1.22,
    };
  }
  if (rowCount <= 28) {
    return {
      fontSize: '8.8pt',
      headerFontSize: '8.8pt',
      cellPaddingY: '2.4px',
      lineHeight: 1.18,
    };
  }
  if (rowCount <= 31) {
    return {
      fontSize: '8.4pt',
      headerFontSize: '8.6pt',
      cellPaddingY: '2px',
      lineHeight: 1.14,
    };
  }
  return {
    fontSize: '7.4pt',
    headerFontSize: '7.8pt',
    cellPaddingY: '1.2px',
    lineHeight: 1.08,
  };
}

const ReportDocument: React.FC<ReportDocumentProps> = ({ settings, rows }) => {
  const density = getTableDensity(rows.length);

  return (
    <div
      className="report-a4-page"
      style={{
        width: '210mm',
        height: '297mm',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        color: '#000000',
        padding: '9mm 14mm 7mm 14mm',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* Outer Black Frame matching the PDF */}
      <div
        style={{
          flex: 1,
          border: '1px solid #000000',
          padding: '5.5mm 5.5mm 6mm 5.5mm',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {/* Header Metadata Table */}
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
            fontFamily: '"Times New Roman", Times, Georgia, serif',
            fontSize: '9.8pt',
            lineHeight: 1.25,
            color: '#000000',
          }}
        >
          <colgroup>
            <col style={{ width: '28%' }} />
            <col style={{ width: '39%' }} />
            <col style={{ width: '33%' }} />
          </colgroup>
          <tbody>
            <tr>
              <td
                rowSpan={3}
                style={{
                  border: '1px solid #000000',
                  textAlign: 'center',
                  verticalAlign: 'middle',
                  padding: '2.5mm 2mm',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '1.5mm',
                  }}
                >
                  {settings.logoDataUrl ? (
                    <img
                      src={settings.logoDataUrl}
                      alt="Logo Perusahaan"
                      style={{
                        maxHeight: '15.5mm',
                        maxWidth: '42mm',
                        objectFit: 'contain',
                        display: 'block',
                      }}
                    />
                  ) : (
                    <DummyReportLogo className="h-[15.5mm] w-[42mm]" />
                  )}
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: '9pt',
                      letterSpacing: '0.2px',
                      textTransform: 'uppercase',
                      lineHeight: 1.15,
                    }}
                  >
                    {settings.formLabel || 'FORMULIR KERJA'}
                  </div>
                </div>
              </td>
              <td
                style={{
                  border: '1px solid #000000',
                  padding: '1.8mm 2.2mm',
                  verticalAlign: 'middle',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span style={{ fontWeight: 700, width: '17.5mm', flexShrink: 0 }}>
                    NO DOK
                  </span>
                  <span style={{ fontWeight: 700 }}>:</span>
                  <span style={{ fontWeight: 700 }}>{settings.documentNumber}</span>
                </div>
              </td>
              <td
                style={{
                  border: '1px solid #000000',
                  padding: '1.8mm 2.2mm',
                  verticalAlign: 'middle',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span style={{ fontWeight: 700, width: '26.5mm', flexShrink: 0 }}>
                    TGL EFEKTIF
                  </span>
                  <span>:</span>
                  <span>{settings.effectiveDate}</span>
                </div>
              </td>
            </tr>
            <tr>
              <td
                style={{
                  border: '1px solid #000000',
                  padding: '1.8mm 2.2mm',
                  verticalAlign: 'middle',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span style={{ fontWeight: 700, width: '17.5mm', flexShrink: 0 }}>
                    REVISI
                  </span>
                  <span>:</span>
                  <span>{settings.revision}</span>
                </div>
              </td>
              <td
                style={{
                  border: '1px solid #000000',
                  padding: '1.8mm 2.2mm',
                  verticalAlign: 'middle',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span style={{ fontWeight: 700, width: '26.5mm', flexShrink: 0 }}>
                    HALAMAN
                  </span>
                  <span>:</span>
                  <span>{settings.pageLabel}</span>
                </div>
              </td>
            </tr>
            <tr>
              <td
                colSpan={2}
                style={{
                  border: '1px solid #000000',
                  padding: '3.2mm 2.2mm',
                  verticalAlign: 'middle',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span style={{ fontWeight: 700, width: '17.5mm', flexShrink: 0 }}>
                    JUDUL
                  </span>
                  <span style={{ fontWeight: 700 }}>:</span>
                  <span style={{ fontWeight: 700, textTransform: 'uppercase' }}>
                    {settings.documentTitle}
                  </span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Centered Document Title */}
        <h1
          style={{
            fontFamily: '"Times New Roman", Times, Georgia, serif',
            fontSize: '12.5pt',
            fontWeight: 700,
            textAlign: 'center',
            textTransform: 'uppercase',
            margin: '6mm 0 3.8mm 0',
            letterSpacing: '0.25px',
            color: '#000000',
          }}
        >
          {renderFormattedTitle(settings.documentTitle || 'MONITORING SUHU RUANGAN SERVER')}
        </h1>

        {/* Main Monitoring Data Table */}
        <div style={{ width: '76%', margin: '0 auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              tableLayout: 'fixed',
              fontFamily: 'Calibri, "Segoe UI", Arial, Helvetica, sans-serif',
              fontSize: density.fontSize,
              lineHeight: density.lineHeight,
              color: '#000000',
            }}
          >
            <colgroup>
              <col style={{ width: '8%' }} />
              <col style={{ width: '24%' }} />
              <col style={{ width: '17%' }} />
              <col style={{ width: '25.5%' }} />
              <col style={{ width: '25.5%' }} />
            </colgroup>
            <thead>
              <tr>
                {['No', 'Tanggal', 'Jam', 'Suhu', 'Kelembaban'].map((header) => (
                  <th
                    key={header}
                    style={{
                      border: '1px solid #000000',
                      padding: `${density.cellPaddingY} 5px`,
                      textAlign: 'center',
                      fontWeight: 700,
                      fontSize: density.headerFontSize,
                      backgroundColor: '#ffffff',
                    }}
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length > 0 ? (
                rows.map((row) => (
                  <tr key={`${row.no}-${row.dateIso}`}>
                    <td
                      style={{
                        border: '1px solid #000000',
                        padding: `${density.cellPaddingY} 5px`,
                        textAlign: 'left',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {row.no}
                    </td>
                    <td
                      style={{
                        border: '1px solid #000000',
                        padding: `${density.cellPaddingY} 6px`,
                        textAlign: 'left',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {row.dateFormatted}
                    </td>
                    <td
                      style={{
                        border: '1px solid #000000',
                        padding: `${density.cellPaddingY} 6px`,
                        textAlign: 'left',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {row.timeFormatted}
                    </td>
                    <td
                      style={{
                        border: '1px solid #000000',
                        padding: `${density.cellPaddingY} 6px`,
                        textAlign: 'left',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {row.temperature !== null ? row.temperature.toFixed(2) : '-'}
                    </td>
                    <td
                      style={{
                        border: '1px solid #000000',
                        padding: `${density.cellPaddingY} 6px`,
                        textAlign: 'left',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {row.humidity !== null ? row.humidity.toFixed(2) : '-'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={5}
                    style={{
                      border: '1px solid #000000',
                      padding: '18px 8px',
                      textAlign: 'center',
                      color: '#475569',
                      fontStyle: 'italic',
                    }}
                  >
                    Belum ada data pembacaan sensor pada periode yang dipilih.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Two Signatories Section */}
        <div
          style={{
            marginTop: 'auto',
            paddingTop: '5mm',
            paddingBottom: '2mm',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '12mm',
            fontFamily: 'Calibri, "Segoe UI", Arial, Helvetica, sans-serif',
            fontSize: '9pt',
            color: '#000000',
          }}
        >
          {/* Left Signatory */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div style={{ fontStyle: 'italic', lineHeight: 1.3 }}>
              {settings.leftSignatoryTitle}
            </div>
            <div
              style={{
                height: '16mm',
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '1mm 0',
              }}
            >
              {settings.leftSignatorySignatureDataUrl && (
                <img
                  src={settings.leftSignatorySignatureDataUrl}
                  alt="Tanda tangan penandatangan kiri"
                  style={{
                    maxHeight: '15mm',
                    maxWidth: '45mm',
                    objectFit: 'contain',
                  }}
                />
              )}
            </div>
            <div
              style={{
                fontWeight: 500,
                textTransform: 'uppercase',
                letterSpacing: '0.15px',
              }}
            >
              {settings.leftSignatoryName}
            </div>
          </div>

          {/* Right Signatory */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            <div style={{ fontStyle: 'italic', lineHeight: 1.3 }}>
              {settings.rightSignatoryTitle}
            </div>
            <div
              style={{
                height: '16mm',
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '1mm 0',
              }}
            >
              {settings.rightSignatorySignatureDataUrl && (
                <img
                  src={settings.rightSignatorySignatureDataUrl}
                  alt="Tanda tangan penandatangan kanan"
                  style={{
                    maxHeight: '15mm',
                    maxWidth: '45mm',
                    objectFit: 'contain',
                  }}
                />
              )}
            </div>
            <div
              style={{
                fontWeight: 500,
                textTransform: 'uppercase',
                letterSpacing: '0.15px',
              }}
            >
              {settings.rightSignatoryName}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Tagline Outside Outer Frame */}
      <div
        style={{
          textAlign: 'center',
          marginTop: '2.2mm',
          fontFamily: 'Calibri, "Segoe UI", Arial, Helvetica, sans-serif',
          fontSize: '11pt',
          fontWeight: 700,
          color: '#1b63ad',
          letterSpacing: '0.2px',
          minHeight: '5mm',
        }}
      >
        {settings.footerTagline}
      </div>
    </div>
  );
};

export default ReportDocument;
