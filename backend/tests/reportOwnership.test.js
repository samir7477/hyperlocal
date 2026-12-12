import assert from "node:assert/strict";
import test from "node:test";
import { deleteMyReport, listMyReports } from "../controllers/reportController.js";
import Claim from "../models/Claim.js";
import ChatReport from "../models/ChatReport.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import Report from "../models/Report.js";

const userId = "507f1f77bcf86cd799439011";
const reportId = "507f1f77bcf86cd799439012";
const sharedImageId = "507f1f77bcf86cd799439013";

function responseCapture() {
  let statusCode = 200;
  let payload;
  return {
    res: {
      status(code) { statusCode = code; return this; },
      json(body) { payload = body; return this; },
    },
    get result() { return { statusCode, payload }; },
  };
}

test("my reports are scoped to the authenticated user and return correct status totals", async (t) => {
  const originalFind = Report.find;
  let filter;
  const records = [
    { _id: reportId, userId, type: "lost", name: "Keys", category: "Keys", description: "Blue keys", location: "Park", date: new Date(), status: "open", imageIds: [] },
    { _id: sharedImageId, userId, type: "found", name: "Wallet", category: "Wallets", description: "Black wallet", location: "Street", date: new Date(), status: "returned", imageIds: [] },
    { _id: "507f1f77bcf86cd799439014", userId, type: "lost", name: "Bag", category: "Bags", description: "Small bag", location: "Cafe", date: new Date(), status: "closed", imageIds: [] },
  ];
  Report.find = (query) => {
    filter = query;
    return { sort: () => ({ lean: async () => records }) };
  };
  t.after(() => { Report.find = originalFind; });

  const response = responseCapture();
  await listMyReports({ user: { id: userId } }, response.res);
  assert.deepEqual(filter, { userId });
  assert.deepEqual(response.result.payload.stats, { lost: 2, found: 1, active: 1, resolved: 2, total: 3 });
  assert.equal(response.result.payload.reports.length, 3);
  assert.ok(response.result.payload.reports.every((report) => report.isOwner));
});

test("post deletion filters by owner and returns not found for a different owner's ID", async (t) => {
  const originalFindOne = Report.findOne;
  let filter;
  Report.findOne = (query) => {
    filter = query;
    return { select: async () => null };
  };
  t.after(() => { Report.findOne = originalFindOne; });

  const response = responseCapture();
  await deleteMyReport({ params: { id: reportId }, user: { id: userId } }, response.res);
  assert.deepEqual(filter, { _id: reportId, userId });
  assert.equal(response.result.statusCode, 404);
  assert.equal(response.result.payload.message, "Report not found.");
});

test("post deletion rejects invalid IDs before querying MongoDB", async (t) => {
  const originalFindOne = Report.findOne;
  Report.findOne = () => { throw new Error("Report lookup should not run."); };
  t.after(() => { Report.findOne = originalFindOne; });

  const response = responseCapture();
  await deleteMyReport({ params: { id: "invalid" }, user: { id: userId } }, response.res);
  assert.equal(response.result.statusCode, 400);
});

test("post deletion removes related records but preserves a GridFS image still referenced elsewhere", async (t) => {
  const originals = {
    findOne: Report.findOne,
    exists: Report.exists,
    deleteOne: Report.deleteOne,
    deleteClaims: Claim.deleteMany,
    findConversations: Conversation.find,
    deleteConversations: Conversation.deleteMany,
    deleteChatReports: ChatReport.deleteMany,
    findMessages: Message.find,
    deleteMessages: Message.deleteMany,
  };
  let deletedImageCheck;
  let deletedParent;
  let deletedClaims;
  Report.findOne = (query) => {
    assert.deepEqual(query, { _id: reportId, userId });
    return { select: async () => ({ _id: reportId, imageIds: [sharedImageId] }) };
  };
  Report.exists = async (query) => {
    deletedImageCheck = query;
    return true;
  };
  Report.deleteOne = async (query) => { deletedParent = query; return { deletedCount: 1 }; };
  Claim.deleteMany = async (query) => { deletedClaims = query; };
  Conversation.find = () => ({ select: () => ({ lean: async () => [] }) });
  Conversation.deleteMany = async () => {};
  ChatReport.deleteMany = async () => {};
  Message.find = () => ({ select: () => ({ lean: async () => [] }) });
  Message.deleteMany = async () => {};
  t.after(() => {
    Report.findOne = originals.findOne;
    Report.exists = originals.exists;
    Report.deleteOne = originals.deleteOne;
    Claim.deleteMany = originals.deleteClaims;
    Conversation.find = originals.findConversations;
    Conversation.deleteMany = originals.deleteConversations;
    ChatReport.deleteMany = originals.deleteChatReports;
    Message.find = originals.findMessages;
    Message.deleteMany = originals.deleteMessages;
  });

  const response = responseCapture();
  await deleteMyReport({ params: { id: reportId }, user: { id: userId } }, response.res);
  assert.equal(response.result.statusCode, 200);
  assert.deepEqual(deletedParent, { _id: reportId, userId });
  assert.deepEqual(deletedClaims, { reportId });
  assert.deepEqual(deletedImageCheck.imageIds.toString(), sharedImageId);
});
