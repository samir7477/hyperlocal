import mongoose from "mongoose";

function getBucket() {
  const database = mongoose.connection.db;
  if (!database) throw new Error("MongoDB must be connected before accessing chat attachments.");
  return new mongoose.mongo.GridFSBucket(database, { bucketName: "chatAttachments" });
}

export function saveChatAttachment(file) {
  return new Promise((resolve, reject) => {
    const bucket = getBucket();
    const name = (file.originalname || "image")
      .split(/[\\/]/)
      .pop()
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .slice(0, 120) || "image";
    const stream = bucket.openUploadStream(name, {
      contentType: file.mimetype,
      metadata: { uploadedAt: new Date() },
    });
    stream.once("error", reject);
    stream.once("finish", () => resolve(stream.id));
    stream.end(file.buffer);
  });
}

export async function removeChatAttachment(id) {
  await getBucket().delete(id);
}

export function streamChatAttachment(id, res, next) {
  const stream = getBucket().openDownloadStream(id);
  stream.once("error", next);
  stream.pipe(res);
}
