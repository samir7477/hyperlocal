import mongoose from "mongoose";

function getBucket() {
  const database = mongoose.connection.db;
  if (!database) {
    throw new Error("MongoDB must be connected before accessing GridFS.");
  }
  return new mongoose.mongo.GridFSBucket(database, { bucketName: "images" });
}

export function saveImage(file) {
  return new Promise((resolve, reject) => {
    const bucket = getBucket();
    const stream = bucket.openUploadStream(file.originalname, {
      contentType: file.mimetype,
      metadata: { uploadedAt: new Date() },
    });

    stream.once("error", reject);
    stream.once("finish", () => resolve(stream.id));
    stream.end(file.buffer);
  });
}

export async function removeImage(id) {
  await getBucket().delete(id);
}

export function streamImage(id, res, next) {
  const bucket = getBucket();
  const stream = bucket.openDownloadStream(id);
  stream.once("error", next);
  stream.pipe(res);
}
