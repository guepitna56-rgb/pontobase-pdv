import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { BarcodeStandardPreference, resolveBarcodeFormat } from '../lib/barcode';

interface BarcodeSvgProps {
  value: string;
  preference?: BarcodeStandardPreference;
  height?: number;
  width?: number;
  fontSize?: number;
  displayValue?: boolean;
  className?: string;
}

export const BarcodeSvg: React.FC<BarcodeSvgProps> = ({
  value,
  preference = 'auto',
  height = 38,
  width = 1.45,
  fontSize = 11,
  displayValue = true,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const resolved = resolveBarcodeFormat(value, preference);
    try {
      setRenderError(false);
      JsBarcode(svgEl, resolved.value, {
        format: resolved.format,
        lineColor: '#000000',
        background: '#ffffff',
        width,
        height,
        displayValue,
        fontSize,
        font: 'JetBrains Mono, monospace',
        textMargin: 2,
        margin: 4,
      });
    } catch {
      try {
        JsBarcode(svgEl, value.trim() || '0000', {
          format: 'CODE128',
          lineColor: '#000000',
          background: '#ffffff',
          width,
          height,
          displayValue,
          fontSize,
          font: 'JetBrains Mono, monospace',
          textMargin: 2,
          margin: 4,
        });
        setRenderError(false);
      } catch {
        setRenderError(true);
      }
    }
  }, [value, preference, height, width, fontSize, displayValue]);

  if (renderError) {
    return (
      <div className="rounded border border-red-200 bg-red-50 px-2 py-1 text-center font-mono text-[10px] text-red-700">
        Código inválido: {value}
      </div>
    );
  }

  return (
    <svg
      ref={svgRef}
      className={`mx-auto block max-w-full ${className}`}
      aria-label={`Código de barras ${value}`}
    />
  );
};
