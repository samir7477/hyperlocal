import mongoose from "mongoose";
import Claim from "../models/Claim.js";
import ChatReport from "../models/ChatReport.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import Report from "../models/Report.js";
import { removeChatAttachment } from "../utils/chatAttachments.js";
import { removeImage, saveImage, streamImage } from "../utils/gridfs.js";

const maximumImageBytes = 100 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png"]);

function isSupportedImage(file) {
  if (file.mimetype === "image/jpeg") {
    return file.buffer.length > 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
  }
  if (file.mimetype === "image/png") {
    return file.buffer.length > 8 &&
      file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  return false;
}

function serializeReport(report, viewerId) {
  const value = report.toObject ? report.toObject() : report;
  return {
    id: value._id.toString(),
    type: value.type,
    name: value.name,
    category: value.category,
    description: value.description,
    location: value.location,
    date: value.date,
    status: value.status,
    isOwner: Boolean(viewerId && value.userId.toString() === viewerId),
    createdAt: value.createdAt,
    imageUrls: (value.imageIds || []).map((id) => `/api/images/${id.toString()}`),
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listReports(req, res) {
  const filter = {};
  if (["lost", "found"].includes(req.query.type)) filter.type = req.query.type;
  if (typeof req.query.category === "string" && req.query.category.trim()) {
    filter.category = req.query.category.trim();
  }
  if (typeof req.query.location === "string" && req.query.location.trim()) {
    filter.location = { $regex: escapeRegex(req.query.location.trim()), $options: "i" };
  }
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    const search = new RegExp(escapeRegex(req.query.q.trim()), "i");
    filter.$or = [{ name: search }, { description: search }, { location: search }];
  }

  const reports = await Report.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  return res.json({ reports: reports.map(serializeReport) });
}

export async function listMyReports(req, res) {
  const reports = await Report.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
  const stats = {
    lost: 0,
    found: 0,
    active: 0,
    resolved: 0,
  };
  for (const report of reports) {
    stats[report.type] += 1;
    if (["open", "claimed"].includes(report.status)) stats.active += 1;
    else stats.resolved += 1;
  }
  return res.json({
    reports: reports.map((report) => serializeReport(report, req.user.id)),
    stats: { ...stats, total: reports.length },
  });
}

export async function deleteMyReport(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid report ID." });
  }

  const report = await Report.findOne({ _id: req.params.id, userId: req.user.id })
    .select("_id imageIds");
  if (!report) return res.status(404).json({ message: "Report not found." });

  const conversations = await Conversation.find({ reportId: report._id }).select("_id").lean();
  const conversationIds = conversations.map((conversation) => conversation._id);
  const messages = conversationIds.length
    ? await Message.find({ conversationId: { $in: conversationIds } })
      .select("attachments.fileId")
      .lean()
    : [];
  const chatAttachmentIds = [...new Set(messages.flatMap((message) =>
    (message.attachments || []).map((attachment) => attachment.fileId.toString())
  ))];
  const imageIds = [...new Set((report.imageIds || []).map((id) => id.toString()))];

  await Promise.all([
    Claim.deleteMany({ reportId: report._id }),
    ...(conversationIds.length ? [
      ChatReport.deleteMany({ conversationId: { $in: conversationIds } }),
      Message.deleteMany({ conversationId: { $in: conversationIds } }),
      Conversation.deleteMany({ _id: { $in: conversationIds } }),
    ] : []),
  ]);
  await Report.deleteOne({ _id: report._id, userId: req.user.id });

  let failedFileCleanups = 0;
  for (const imageId of imageIds) {
    try {
      const objectId = new mongoose.Types.ObjectId(imageId);
      const stillReferenced = await Report.exists({ imageIds: objectId });
      if (!stillReferenced) await removeImage(objectId);
    } catch (error) {
      failedFileCleanups += 1;
      console.error("Could not clean up a deleted report image:", error);
    }
  }
  for (const attachmentId of chatAttachmentIds) {
    try {
      const objectId = new mongoose.Types.ObjectId(attachmentId);
      const stillReferenced = await Message.exists({ "attachments.fileId": objectId });
      if (!stillReferenced) await removeChatAttachment(objectId);
    } catch (error) {
      failedFileCleanups += 1;
      console.error("Could not clean up a deleted chat attachment:", error);
    }
  }

  return res.json({
    message: "Your post and its associated data were deleted.",
    cleanupWarning: failedFileCleanups
      ? "The post was deleted, but some associated files could not be removed."
      : null,
  });
}

export async function getReport(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid report ID." });
  }
  const report = await Report.findById(req.params.id);
  if (!report) return res.status(404).json({ message: "Report not found." });
  return res.json({ report: serializeReport(report, req.user?.id) });
}

export async function createReport(req, res) {
  const { type, name, category, description, location, date, contact } = req.body;
  const values = [name, category, description, location, date, contact];

  if (!["lost", "found"].includes(type) || values.some((value) => typeof value !== "string" || !value.trim())) {
    return res.status(400).json({ message: "Complete every required report field." });
  }
  if (name.length > 120 || category.length > 60 || description.length > 2000 ||
      location.length > 200 || contact.length > 200) {
    return res.status(400).json({ message: "One or more fields exceed the allowed length." });
  }
  const reportDate = new Date(date);
  if (Number.isNaN(reportDate.getTime()) || reportDate > new Date()) {
    return res.status(400).json({ message: "Enter a valid date that is not in the future." });
  }
  const files = req.files || [];
  if (files.length > 5) {
    return res.status(400).json({ message: "A report can include up to five photos." });
  }
  for (const file of files) {
    if (!allowedTypes.has(file.mimetype) || !isSupportedImage(file)) {
      return res.status(400).json({ message: "Only valid JPG and PNG images are accepted." });
    }
    if (file.size > maximumImageBytes) {
      return res.status(413).json({ message: "Each image must be 100 KB or smaller." });
    }
  }

  const savedImageIds = [];
  try {
    for (const file of files) savedImageIds.push(await saveImage(file));
    const report = await Report.create({
      type,
      name: name.trim(),
      category: category.trim(),
      description: description.trim(),
      location: location.trim(),
      date: reportDate,
      contact: contact.trim(),
      imageIds: savedImageIds,
      userId: req.user.id,
    });
    return res.status(201).json({ report: serializeReport(report) });
  } catch (error) {
    const cleanupResults = await Promise.allSettled(savedImageIds.map(removeImage));
    cleanupResults.forEach((result) => {
      if (result.status === "rejected") console.error("Could not remove an orphaned GridFS image:", result.reason);
    });
    throw error;
  }
}

export async function getImage(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid image ID." });
  }

  try {
    const imageId = new mongoose.Types.ObjectId(req.params.id);
    const metadata = await mongoose.connection.db.collection("images.files").findOne({ _id: imageId });
    if (!metadata) return res.status(404).json({ message: "Image not found." });

    res.set("Content-Type", metadata.contentType || "application/octet-stream");
    res.set("Cache-Control", "public, max-age=86400");
    res.set("X-Content-Type-Options", "nosniff");
    streamImage(imageId, res, next);
  } catch (error) {
    return next(error);
  }
}

export async function createClaim(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid report ID." });
  }
  const details = typeof req.body.details === "string" ? req.body.details.trim() : "";
  if (!details || details.length > 1500) {
    return res.status(400).json({ message: "Tell us how you can identify this item." });
  }

  const report = await Report.findById(req.params.id);
  if (!report) return res.status(404).json({ message: "Report not found." });
  if (report.type !== "lost" || report.status !== "open") {
    return res.status(409).json({ message: "This item is not currently accepting ownership claims." });
  }
  if (report.userId.toString() === req.user.id) {
    return res.status(403).json({ message: "You cannot claim your own report." });
  }
  const existing = await Claim.exists({
    reportId: report._id,
    userId: req.user.id,
    status: "pending",
  });
  if (existing) return res.status(409).json({ message: "You already have a pending claim for this item." });

  const claim = await Claim.create({ reportId: report._id, userId: req.user.id, details });
  return res.status(201).json({ message: "Your ownership claim was sent.", claimId: claim.id });
}
