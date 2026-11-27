const QRCode = require('qrcode');

const qrDataUrl = async (text) => {
  return QRCode.toDataURL(String(text), {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 320,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
};

const qrSvg = async (text) => {
  return QRCode.toString(String(text), {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
};

module.exports = { qrDataUrl, qrSvg };
