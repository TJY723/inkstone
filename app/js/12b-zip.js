/* ============================================================
   12b — 最小 ZIP 写入器（store 模式，无压缩）
   EPUB 与 DOCX 本质都是 ZIP，用它把内存中的文件打包成合规二进制。
   参照 PKWARE APPNOTE：本地文件头 + 中央目录 + EOCD。
   ============================================================ */

/* ---------- CRC32 ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

const _enc = new TextEncoder();
const toBytes = (s) => (s instanceof Uint8Array ? s : _enc.encode(s));

/* DOS 时间格式 */
function dosDateTime(d = new Date()) {
  const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31);
  const date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
  return { time, date };
}

/**
 * 打包 ZIP（不压缩，method 0）
 * @param {Array<{name:string, data:string|Uint8Array}>} files
 * @returns {Blob}
 */
function makeZip(files) {
  const { time, date } = dosDateTime();
  const chunks = [];       // 顺序写出的各段字节
  const central = [];      // 中央目录记录
  let offset = 0;

  files.forEach(f => {
    const nameBytes = _enc.encode(f.name);
    const data = toBytes(f.data);
    const crc = crc32(data);

    // 本地文件头（30 字节 + 文件名）
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);   // 签名 PK\x03\x04
    lv.setUint16(4, 20, true);           // 解压所需版本 2.0
    lv.setUint16(6, 0x0800, true);       // 通用标志：UTF-8 文件名
    lv.setUint16(8, 0, true);            // 压缩方法：store
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); // 压缩后大小
    lv.setUint32(22, data.length, true); // 原始大小
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);           // 扩展字段长度
    lh.set(nameBytes, 30);
    chunks.push(lh, data);

    // 中央目录记录（46 字节 + 文件名）
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);   // 签名 PK\x01\x02
    cv.setUint16(4, 20, true);           // 创建版本
    cv.setUint16(6, 20, true);           // 解压所需版本
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);           // 扩展字段
    cv.setUint16(32, 0, true);           // 注释长度
    cv.setUint16(34, 0, true);           // 起始磁盘号
    cv.setUint16(36, 0, true);           // 内部属性
    cv.setUint32(38, 0, true);           // 外部属性
    cv.setUint32(42, offset, true);      // 本地头相对偏移
    ch.set(nameBytes, 46);
    central.push(ch);

    offset += lh.length + data.length;
  });

  const cdSize = central.reduce((a, c) => a + c.length, 0);

  // 中央目录结束记录（22 字节）
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);     // 签名 PK\x05\x06
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...chunks, ...central, eocd], { type: 'application/zip' });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* XML 文本转义（比 esc 更严格：还要处理控制字符） */
function xmlEsc(s) {
  return String(s ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;' }[c]));
}
