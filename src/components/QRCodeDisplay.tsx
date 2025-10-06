// src/components/QRCodeDisplay.tsx
import { useState, useEffect } from 'react';
import { QrCode, Copy, Check } from 'lucide-react';
import { generateQRCode } from '../utils/qr-generator';

interface QRCodeDisplayProps {
  url: string;
  title: string;
}

export function QRCodeDisplay({ url, title }: QRCodeDisplayProps) {
  const [qrCode, setQrCode] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (url) {
      generateQRCode(url).then(setQrCode).catch(console.error);
    }
  }, [url]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Copy failed:', error);
    }
  };

  if (!url) return null;

  return (
    <div className="flex flex-col items-center gap-4 p-6 bg-white rounded-lg border border-gray-200">
      <h3 className="text-lg font-semibold">{title}</h3>

      {qrCode && (
        <div className="p-4 bg-white rounded-lg border-2 border-gray-300">
          <img src={qrCode} alt="QR Code" className="w-64 h-64" />
        </div>
      )}

      <div className="flex items-center gap-2 w-full">
        <input
          type="text"
          value={url}
          readOnly
          className="flex-1 px-3 py-2 text-sm bg-gray-50 border border-gray-300 rounded-md font-mono"
        />
        <button
          onClick={handleCopy}
          className="p-2 hover:bg-gray-100 rounded-md transition-colors"
          title="Copy link"
        >
          {copied ? (
            <Check className="w-5 h-5 text-green-600" />
          ) : (
            <Copy className="w-5 h-5 text-gray-600" />
          )}
        </button>
      </div>

      <p className="text-xs text-gray-500 text-center max-w-sm">
        Scan the QR code or share the link with the other person
      </p>
    </div>
  );
}
