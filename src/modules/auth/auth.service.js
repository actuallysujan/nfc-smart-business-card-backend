const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const authRepo = require("./auth.repository");
const {
  saveUploadedFile,
  cleanupUnsavedFiles,
  deleteStoredImage,
} = require("../../config/upload");
const { isValidUserIdentifier } = require("../../utils/userId");

const formatImages = (images = []) =>
  images.map((img) => ({
    _id: img._id,
    url: img.url,
    caption: img.caption || "",
    uploadedAt: img.uploadedAt,
  }));

const parseArrayField = (value, fieldName) => {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new Error(`${fieldName} must be a valid JSON array`);
    }
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`${fieldName} must be an array`);
  }
  return parsed;
};

const parseCaptions = (captionsInput) => {
  if (Array.isArray(captionsInput)) return captionsInput;
  if (typeof captionsInput === "string") {
    try {
      const parsed = JSON.parse(captionsInput);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Treat plain string as a single caption applied to uploaded images
    }
    return [captionsInput];
  }
  return [];
};

const login = async ({ email, password }) => {
  const user = await authRepo.findByEmail(email);
  if (!user) throw new Error("Invalid credentials");

  if (!user.isActive) {
    throw new Error("Account deactivated");
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) throw new Error("Invalid credentials");

  const token = jwt.sign(
    { userId: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );

  return { token, user };
};

const registerSuperAdmin = async (data) => {
  const existing = await authRepo.findByEmail(data.email);
  if (existing) throw new Error("User already exists");

  const hashed = await bcrypt.hash(data.password, 10);

  return authRepo.createUser({
    ...data,
    password: hashed,
    role: "SUPER_ADMIN",
  });
};

const registerUser = async (data, createdByUserId) => {
  const { name, email, password, role } = data;

  if (!name || !email || !password) {
    throw new Error("All fields are required");
  }

  const allowedRoles = ["USER", "ADMIN"];
  if (role && !allowedRoles.includes(role)) {
    throw new Error("Invalid role. Only USER or ADMIN roles can be assigned.");
  }

  const existing = await authRepo.findByEmail(email);
  if (existing) throw new Error("User already exists");

  const hashed = await bcrypt.hash(password, 10);

  return authRepo.createUser({
    name,
    email,
    password: hashed,
    role: role || "USER",
    createdBy: createdByUserId,
  });
};

const getAllUsers = async () => {
  const users = await authRepo.findAllUsers();

  const formattedUsers = users.map(user => ({
    id: user.userId || user._id,
    userId: user.userId || user._id,
    _id: user._id,
    name: user.name,
    lastName: user.lastName || "",
    email: user.email,
    bio: user.bio,
    phone: user.mobileNumber || "Not provided",
    address: user.permanentAddress || "Not provided",
    joinDate: user.createdAt ? user.createdAt.toISOString().split('T')[0] : "N/A",
    status: user.isActive ? "Active" : "Inactive",
    role: user.role,
    currentPosition: user.currentPosition,
    profileImage: user.profileImage || "",
    images: formatImages(user.images),
    experience: user.experience || [],
    education: user.education || [],
    createdBy: user.createdBy ? {
      userId: user.createdBy.userId || user.createdBy._id,
      name: user.createdBy.name,
      email: user.createdBy.email
    } : null,
  }));

  return formattedUsers;
};

const formatPublicProfile = (user) => ({
  userId: user.userId || user._id,
  name: user.name,
  fullName: user.name,
  lastName: user.lastName || "",
  email: user.email,
  bio: user.bio || "",
  mobileNumber: user.mobileNumber || "",
  permanentAddress: user.permanentAddress || "",
  profileImage: user.profileImage || "",
  images: formatImages(user.images),
  currentPosition: user.currentPosition || "",
  experience: user.experience || [],
  education: user.education || [],
});

const getUserById = async (userId) => {
  if (!isValidUserIdentifier(userId)) {
    throw createServiceError("Invalid user ID", 400);
  }
  const user = await authRepo.findByUserIdentifier(userId);
  if (!user) throw createServiceError("User not found", 404);
  return user;
};

const getPublicUserProfile = async (userId) => {
  const user = await getUserById(userId);
  if (!user.isActive) {
    throw createServiceError("User not found", 404);
  }
  return formatPublicProfile(user);
};

const promoteToAdmin = async (userId) => {
  const user = await getUserById(userId);

  if (user.role === "SUPER_ADMIN") {
    throw new Error("Cannot modify super admin role");
  }

  if (user.role === "ADMIN") {
    throw new Error("User is already an admin");
  }

  return authRepo.updateUserRole(user._id, "ADMIN");
};

const demoteToUser = async (userId) => {
  const user = await getUserById(userId);

  if (user.role === "SUPER_ADMIN") {
    throw new Error("Cannot modify super admin role");
  }

  if (user.role === "USER") {
    throw new Error("User already has USER role");
  }

  return authRepo.updateUserRole(user._id, "USER");
};

const deactivateUser = async (userId, currentUserId) => {
  const user = await getUserById(userId);

  if (user.role === "SUPER_ADMIN") {
    throw new Error("Cannot deactivate super admin account");
  }

  if (user._id.toString() === currentUserId.toString()) {
    throw new Error("Cannot deactivate your own account");
  }

  return authRepo.updateUserStatus(user._id, false);
};

const activateUser = async (userId) => {
  const user = await getUserById(userId);

  return authRepo.updateUserStatus(user._id, true);
};

const deleteUser = async (userId, currentUserId) => {
  const user = await getUserById(userId);

  if (user.role === "SUPER_ADMIN") {
    throw new Error("Cannot delete super admin account");
  }

  if (user._id.toString() === currentUserId.toString()) {
    throw new Error("Cannot delete your own account");
  }

  const deletedUser = await authRepo.deleteUser(user._id);

  await deleteStoredImage(user.profileImagePublicId, user.profileImage);
  if (Array.isArray(user.images) && user.images.length > 0) {
    await Promise.all(
      user.images.map((img) => deleteStoredImage(img.publicId, img.url))
    );
  }

  return deletedUser;
};

const createServiceError = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const cleanupUploadedFiles = async (files = []) => {
  await cleanupUnsavedFiles(files);
};

const ensureCanEditUser = async (targetUserId, actorUser) => {
  const targetUser = await getUserById(targetUserId);

  if (
    actorUser &&
    targetUser.role === "SUPER_ADMIN" &&
    actorUser.role !== "SUPER_ADMIN" &&
    targetUser._id.toString() !== actorUser._id.toString()
  ) {
    throw createServiceError("Cannot modify super admin profile", 403);
  }

  return targetUser;
};

const updateOwnProfile = async (
  userId,
  data = {},
  file = null,
  { allowEmail = false } = {}
) => {
  const {
    name,
    lastName,
    email,
    bio,
    mobileNumber,
    permanentAddress,
    currentPosition,
    experience,
    education,
  } = data;

  // Build update object with only provided fields
  const updateData = {};

  if (name !== undefined) updateData.name = name;
  if (bio !== undefined) updateData.bio = bio;
  if (lastName !== undefined) updateData.lastName = lastName;
  if (mobileNumber !== undefined) updateData.mobileNumber = mobileNumber;
  if (permanentAddress !== undefined) updateData.permanentAddress = permanentAddress;
  if (currentPosition !== undefined) updateData.currentPosition = currentPosition;

  if (allowEmail && email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const existingWithEmail = await authRepo.findByEmail(normalizedEmail);
    if (
      existingWithEmail &&
      existingWithEmail._id.toString() !== userId.toString()
    ) {
      if (file) await cleanupUploadedFiles([file], "profiles");
      throw createServiceError("Email is already in use", 400);
    }
    updateData.email = normalizedEmail;
  }

  if (experience !== undefined) {
    try {
      updateData.experience = parseArrayField(experience, "Experience");
    } catch (err) {
      if (file) await cleanupUploadedFiles([file], "profiles");
      throw err;
    }
  }

  if (education !== undefined) {
    try {
      updateData.education = parseArrayField(education, "Education");
    } catch (err) {
      if (file) await cleanupUploadedFiles([file], "profiles");
      throw err;
    }
  }

  let previousProfilePublicId = "";
  let previousProfileImage = "";
  let uploadedProfile = null;

  if (file) {
    const existingUser = await authRepo.findById(userId);
    if (!existingUser) {
      await cleanupUploadedFiles([file]);
      throw createServiceError("User not found", 404);
    }
    uploadedProfile = await saveUploadedFile(file, "profiles", existingUser._id);
    previousProfilePublicId = existingUser.profileImagePublicId || "";
    previousProfileImage = existingUser.profileImage || "";
    updateData.profileImage = uploadedProfile.url;
    updateData.profileImagePublicId = uploadedProfile.publicId;
  }

  // Use the repository method for update
  let user;
  try {
    user = await authRepo.updateUserProfile(userId, updateData);
  } catch (err) {
    if (uploadedProfile) {
      await deleteStoredImage(uploadedProfile.publicId, uploadedProfile.url);
    }
    throw err;
  }

  if (!user) {
    if (uploadedProfile) {
      await deleteStoredImage(uploadedProfile.publicId, uploadedProfile.url);
    }
    throw createServiceError("User not found", 404);
  }

  if (
    uploadedProfile &&
    (previousProfilePublicId || previousProfileImage) &&
    previousProfilePublicId !== uploadedProfile.publicId
  ) {
    await deleteStoredImage(previousProfilePublicId, previousProfileImage);
  }

  return user;
};

const updateProfilePicture = async (userId, file) => {
  if (!file) {
    throw new Error("Profile picture file is required");
  }
  return updateOwnProfile(userId, {}, file);
};

const deleteProfilePicture = async (userId) => {
  const existingUser = await authRepo.findById(userId);
  if (!existingUser) throw createServiceError("User not found", 404);

  const previousProfilePublicId = existingUser.profileImagePublicId || "";
  const previousProfileImage = existingUser.profileImage || "";

  const user = await authRepo.updateUserProfile(userId, {
    profileImage: "",
    profileImagePublicId: "",
  });

  await deleteStoredImage(previousProfilePublicId, previousProfileImage);

  return user;
};

const getOwnImages = async (userId) => {
  const user = await authRepo.findById(userId);
  if (!user) throw createServiceError("User not found", 404);

  return {
    profileImage: user.profileImage || "",
    images: formatImages(user.images),
  };
};

const addImages = async (userId, files = [], captionsInput) => {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error("At least one image file is required");
  }

  const existingUser = await authRepo.findById(userId);
  if (!existingUser) {
    await cleanupUploadedFiles(files);
    throw createServiceError("User not found", 404);
  }

  const captions = parseCaptions(captionsInput);
  const uploadedDocs = await Promise.all(
    files.map(async (file, index) => {
      const { url, publicId } = await saveUploadedFile(
        file,
        "images",
        existingUser._id
      );
      const caption =
        captions[index] !== undefined
          ? String(captions[index]).trim()
          : captions.length === 1
            ? String(captions[0]).trim()
            : "";

      return {
        url,
        publicId,
        caption,
      };
    })
  );

  let user;
  try {
    user = await authRepo.addUserImages(userId, uploadedDocs);
  } catch (err) {
    await Promise.all(
      uploadedDocs.map((img) => deleteStoredImage(img.publicId, img.url))
    );
    throw err;
  }

  if (!user) {
    await Promise.all(
      uploadedDocs.map((img) => deleteStoredImage(img.publicId, img.url))
    );
    throw createServiceError("User not found", 404);
  }

  return {
    user,
    images: formatImages(user.images),
  };
};

const updateImageCaption = async (userId, imageId, caption) => {
  if (!mongoose.Types.ObjectId.isValid(imageId)) {
    throw createServiceError("Invalid image ID", 400);
  }
  if (typeof caption !== "string") {
    throw createServiceError("Caption must be a string", 400);
  }

  const user = await authRepo.updateUserImageCaption(
    userId,
    imageId,
    caption.trim()
  );
  if (!user) throw createServiceError("Image not found", 404);

  return formatImages(user.images);
};

const deleteImage = async (userId, imageId) => {
  if (!mongoose.Types.ObjectId.isValid(imageId)) {
    throw createServiceError("Invalid image ID", 400);
  }

  const existingUser = await authRepo.findById(userId);
  if (!existingUser) throw createServiceError("User not found", 404);

  const targetImage = existingUser.images?.id(imageId);
  if (!targetImage) throw createServiceError("Image not found", 404);

  const updatedUser = await authRepo.removeUserImage(userId, imageId);
  await deleteStoredImage(targetImage.publicId, targetImage.url);

  return formatImages(updatedUser.images);
};

const updateUserProfileByAdmin = async (
  targetUserId,
  data = {},
  file = null,
  actorUser = null
) => {
  let targetUser;
  try {
    targetUser = await ensureCanEditUser(targetUserId, actorUser);
  } catch (err) {
    if (file) await cleanupUploadedFiles([file], "profiles");
    throw err;
  }
  return updateOwnProfile(targetUser._id, data, file, { allowEmail: true });
};

const updateUserPictureByAdmin = async (targetUserId, file, actorUser = null) => {
  let targetUser;
  try {
    targetUser = await ensureCanEditUser(targetUserId, actorUser);
  } catch (err) {
    if (file) await cleanupUploadedFiles([file], "profiles");
    throw err;
  }
  return updateProfilePicture(targetUser._id, file);
};

const deleteUserPictureByAdmin = async (targetUserId, actorUser = null) => {
  const targetUser = await ensureCanEditUser(targetUserId, actorUser);
  return deleteProfilePicture(targetUser._id);
};

const addUserImagesByAdmin = async (
  targetUserId,
  files = [],
  captionsInput,
  actorUser = null
) => {
  let targetUser;
  try {
    targetUser = await ensureCanEditUser(targetUserId, actorUser);
  } catch (err) {
    if (Array.isArray(files) && files.length > 0) {
      await cleanupUploadedFiles(files, "images");
    }
    throw err;
  }
  return addImages(targetUser._id, files, captionsInput);
};

const updateUserImageCaptionByAdmin = async (
  targetUserId,
  imageId,
  caption,
  actorUser = null
) => {
  const targetUser = await ensureCanEditUser(targetUserId, actorUser);
  return updateImageCaption(targetUser._id, imageId, caption);
};

const deleteUserImageByAdmin = async (
  targetUserId,
  imageId,
  actorUser = null
) => {
  const targetUser = await ensureCanEditUser(targetUserId, actorUser);
  return deleteImage(targetUser._id, imageId);
};

module.exports = {
  login,
  registerSuperAdmin,
  registerUser,
  getAllUsers,
  getUserById,
  getPublicUserProfile,
  formatPublicProfile,
  promoteToAdmin,
  demoteToUser,
  deactivateUser,
  activateUser,
  deleteUser,
  updateOwnProfile,
  updateProfilePicture,
  deleteProfilePicture,
  getOwnImages,
  addImages,
  updateImageCaption,
  deleteImage,
  updateUserProfileByAdmin,
  updateUserPictureByAdmin,
  deleteUserPictureByAdmin,
  addUserImagesByAdmin,
  updateUserImageCaptionByAdmin,
  deleteUserImageByAdmin,
  formatImages,
};