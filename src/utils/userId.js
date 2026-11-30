const mongoose = require("mongoose");
const Counter = require("../models/counter.model");
const User = require("../models/user.model");

const USER_ID_PATTERN = /^uid_\d+$/i;

const formatUserId = (seq) => `uid_${String(seq).padStart(3, "0")}`;

const isCustomUserId = (value) =>
  typeof value === "string" && USER_ID_PATTERN.test(value.trim());

const isValidUserIdentifier = (value) =>
  isCustomUserId(value) ||
  value instanceof mongoose.Types.ObjectId ||
  (typeof value === "string" && mongoose.Types.ObjectId.isValid(value));

const getNextUserId = async () => {
  const counter = await Counter.findByIdAndUpdate(
    "userId",
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return formatUserId(counter.seq);
};

const syncAndBackfillUserIds = async () => {
  const existing = await User.find({ userId: { $regex: /^uid_\d+$/i } })
    .select("userId")
    .lean();

  let maxSeq = 0;
  for (const doc of existing) {
    const num = Number.parseInt(String(doc.userId).slice(4), 10);
    if (!Number.isNaN(num) && num > maxSeq) {
      maxSeq = num;
    }
  }

  const currentCounter = await Counter.findById("userId").lean();
  if (!currentCounter || currentCounter.seq < maxSeq) {
    await Counter.findByIdAndUpdate(
      "userId",
      { $max: { seq: maxSeq } },
      { upsert: true }
    );
  }

  const missingUsers = await User.find({
    $or: [{ userId: { $exists: false } }, { userId: null }, { userId: "" }],
  })
    .select("_id")
    .sort({ createdAt: 1, _id: 1 })
    .lean();

  for (const doc of missingUsers) {
    const nextUserId = await getNextUserId();
    await User.updateOne({ _id: doc._id }, { $set: { userId: nextUserId } });
  }
};

module.exports = {
  formatUserId,
  isCustomUserId,
  isValidUserIdentifier,
  getNextUserId,
  syncAndBackfillUserIds,
};
