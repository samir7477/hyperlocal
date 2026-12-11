export const maximumMessageLength = 2000;
export const maximumAttachmentBytes = 5 * 1024 * 1024;
export const maximumAttachmentsPerMessage = 3;

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function sanitizeMessageText(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

export function isValidChatImage(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length > maximumAttachmentBytes) return false;
  if (file.mimetype === "image/jpeg") {
    return file.buffer.length > 3 &&
      file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
  }
  if (file.mimetype === "image/png") {
    return file.buffer.length > pngSignature.length &&
      file.buffer.subarray(0, pngSignature.length).equals(pngSignature);
  }
  return false;
}

export function parseMessagePageSize(value) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 30;
  return Math.min(50, Math.max(1, Number(value)));
}
