const mongoose = require("mongoose");
const User = require("../../models/user.model");
const ContactMessage = require("../../models/contactMessage.model");
const { getNextUserId, isCustomUserId } = require("../../utils/userId");

const findByEmail = (email) => {
  if (typeof email !== "string") return Promise.resolve(null);
  const normalized = email.trim().toLowerCase();
  if (!normalized) return Promise.resolve(null);
  return User.findOne({ email: normalized });
};

const findById = (id) => {
  if (
    !(id instanceof mongoose.Types.ObjectId) &&
    !(typeof id === "string" && mongoose.Types.ObjectId.isValid(id))
  ) {
    return Promise.resolve(null);
  }
  return User.findById(id)
    .select("-password")
    .populate("createdBy", "name email userId");
};

const findByIdWithPassword = (id) => {
  if (
    !(id instanceof mongoose.Types.ObjectId) &&
    !(typeof id === "string" && mongoose.Types.ObjectId.isValid(id))
  ) {
    return Promise.resolve(null);
  }
  return User.findById(id);
};

const findByUserIdentifier = (identifier) => {
  if (isCustomUserId(identifier)) {
    return User.findOne({ userId: identifier.trim().toLowerCase() })
      .select("-password")
      .populate("createdBy", "name email userId");
  }
  if (
    identifier instanceof mongoose.Types.ObjectId ||
    (typeof identifier === "string" && mongoose.Types.ObjectId.isValid(identifier))
  ) {
    return findById(identifier);
  }
  return Promise.resolve(null);
};

const createUser = async (data) => {
  const payload = { ...data };
  if (!payload.userId) {
    payload.userId = await getNextUserId();
  }
  return User.create(payload);
};

const findAllUsers = () => {
  return User.find()
    .select("-password")
    .populate("createdBy", "name email userId")
    .sort({ createdAt: -1 });
};

const updateUserRole = async (userId, role) => {
  const user = await User.findById(userId);
  user.role = role;
  await user.save();
  return user;
};

const updateUserStatus = async (userId, isActive) => {
  const user = await User.findById(userId);
  user.isActive = isActive;
  await user.save();
  return user;
};

const deleteUser = async (userId) => {
  const user = await User.findById(userId);
  await user.deleteOne();
  return user;
};

const updateUserProfile = async (userId, updateData) => {
  return User.findByIdAndUpdate(
    userId,
    { $set: updateData },
    { new: true, runValidators: true }
  )
    .select("-password")
    .populate("createdBy", "name email");
};

const addUserImages = async (userId, images) => {
  return User.findByIdAndUpdate(
    userId,
    { $push: { images: { $each: images } } },
    { new: true, runValidators: true }
  )
    .select("-password")
    .populate("createdBy", "name email");
};

const updateUserImageCaption = async (userId, imageId, caption) => {
  return User.findOneAndUpdate(
    { _id: userId, "images._id": imageId },
    { $set: { "images.$.caption": caption } },
    { new: true, runValidators: true }
  )
    .select("-password")
    .populate("createdBy", "name email");
};

const removeUserImage = async (userId, imageId) => {
  return User.findByIdAndUpdate(
    userId,
    { $pull: { images: { _id: imageId } } },
    { new: true }
  )
    .select("-password")
    .populate("createdBy", "name email");
};

const createContactMessage = (data) => {
  return ContactMessage.create(data);
};

const findContactMessagesByRecipient = (recipientId) => {
  return ContactMessage.find({ recipient: recipientId })
    .sort({ createdAt: -1 });
};

const markContactMessageRead = (recipientId, messageId) => {
  return ContactMessage.findOneAndUpdate(
    { _id: messageId, recipient: recipientId },
    { $set: { isRead: true } },
    { new: true }
  );
};

const deleteContactMessage = (recipientId, messageId) => {
  return ContactMessage.findOneAndDelete({
    _id: messageId,
    recipient: recipientId,
  });
};

const deleteContactMessagesByRecipient = (recipientId) => {
  return ContactMessage.deleteMany({ recipient: recipientId });
};

const updateUserPassword = (userId, hashedPassword) => {
  return User.findByIdAndUpdate(
    userId,
    { $set: { password: hashedPassword } },
    { new: true }
  )
    .select("-password")
    .populate("createdBy", "name email userId");
};

module.exports = {
  findByEmail,
  findById,
  findByIdWithPassword,
  findByUserIdentifier,
  createUser,
  findAllUsers,
  updateUserRole,
  updateUserStatus,
  updateUserPassword,
  deleteUser,
  updateUserProfile,
  addUserImages,
  updateUserImageCaption,
  removeUserImage,
  createContactMessage,
  findContactMessagesByRecipient,
  markContactMessageRead,
  deleteContactMessage,
  deleteContactMessagesByRecipient,
};