const authService = require("./auth.service");
const logger = require("../../config/logger");

const formatProfileResponse = (user) => ({
  userId: user._id,
  fullName: user.name,
  lastName: user.lastName,
  email: user.email,
  bio: user.bio,
  mobileNumber: user.mobileNumber,
  permanentAddress: user.permanentAddress,
  profileImage: user.profileImage || "",
  images: authService.formatImages(user.images),
  role: user.role,
  currentPosition: user.currentPosition,
  experience: user.experience,
  education: user.education,
  isActive: user.isActive,
  createdBy: user.createdBy,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

///Logger==>>>
exports.login = async (req, res) => {
  try {
    logger.info("Login attempt", { email: req.body.email });

    res.status(200).json({ message: "Login success" });
  } catch (error) {
    logger.error("Login failed", error);
    res.status(500).json({ message: "Server error" });
  }
};
/* ================= PUBLIC ================= */
const login = async (req, res) => {
  try {
    const result = await authService.login(req.body);
    res.json({
      message: "Login successful",
      token: result.token,
      user: {
        userId: result.user._id,
        name: result.user.name,
        email: result.user.email,
        role: result.user.role,
      },
    });
  } catch (error) {
    res.status(401).json({ message: error.message });
  }
};

const registerSuperAdmin = async (req, res) => {
  try {
    const user = await authService.registerSuperAdmin(req.body);
    res.status(201).json({
      message: "Super admin created successfully",
      user: {
        userId: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

/* ================= PROTECTED (SUPER_ADMIN ONLY) ================= */

const registerUser = async (req, res) => {
  try {
    const user = await authService.registerUser(req.body, req.user._id);
    res.status(201).json({
      message: "User registered successfully",
      user: {
        userId: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const promoteToAdmin = async (req, res) => {
  try {
    const user = await authService.promoteToAdmin(req.params.userId);
    res.json({
      message: "User promoted to ADMIN successfully",
      user: {
        userId: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const demoteToUser = async (req, res) => {
  try {
    const user = await authService.demoteToUser(req.params.userId);
    res.json({
      message: "User demoted to USER successfully",
      user: {
        userId: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

/* ================= PROTECTED (SUPER_ADMIN & ADMIN) ================= */

const getAllUsers = async (req, res) => {
  try {
    const users = await authService.getAllUsers();

    res.status(200).json({
      message: "Users retrieved successfully",
      count: users.length,
      users,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getPublicUserProfile = async (req, res) => {
  try {
    const user = await authService.getPublicUserProfile(req.params.userId);

    res.json({
      message: "Public profile retrieved successfully",
      user,
    });
  } catch (error) {
    res.status(error.statusCode || 404).json({ message: error.message });
  }
};

const getUserById = async (req, res) => {
  try {
    const user = await authService.getUserById(req.params.userId);

    if (req.user?.role === "USER") {
      if (!user.isActive) {
        return res.status(404).json({ message: "User not found" });
      }
      return res.json({
        message: "User retrieved successfully",
        user: authService.formatPublicProfile(user),
      });
    }

    res.json({
      message: "User retrieved successfully",
      user,
    });
  } catch (error) {
    res.status(error.statusCode || 404).json({ message: error.message });
  }
};

const deactivateUser = async (req, res) => {
  try {
    const user = await authService.deactivateUser(req.params.userId, req.user._id);
    res.json({
      message: "User deactivated successfully",
      user: {
        userId: user._id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const activateUser = async (req, res) => {
  try {
    const user = await authService.activateUser(req.params.userId);
    res.json({
      message: "User activated successfully",
      user: {
        userId: user._id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const deleteUser = async (req, res) => {
  try {
    const user = await authService.deleteUser(req.params.userId, req.user._id);
    res.json({
      message: "User deleted permanently",
      deletedUser: {
        userId: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

/* ================= PROTECTED (ALL AUTHENTICATED USERS) ================= */

const getOwnProfile = async (req, res) => {
  try {
    const user = await authService.getUserById(req.user._id);

    res.json({
      message: "Profile retrieved successfully",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    res.status(404).json({ message: error.message });
  }
};

const updateOwnProfile = async (req, res) => {
  try {
    // Check if user is authenticated
    if (!req.user || !req.user._id) {
      return res.status(401).json({ message: "User not authenticated" });
    }

    const hasBody = req.body && Object.keys(req.body).length > 0;
    if (!hasBody && !req.file) {
      return res.status(400).json({ message: "No data provided" });
    }

    const user = await authService.updateOwnProfile(
      req.user._id,
      req.body,
      req.file
    );
    res.json({
      message: "Profile updated successfully",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const uploadProfilePicture = async (req, res) => {
  try {
    const user = await authService.updateProfilePicture(req.user._id, req.file);
    res.json({
      message: "Profile picture updated successfully",
      profileImage: user.profileImage,
      user: formatProfileResponse(user),
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const deleteProfilePicture = async (req, res) => {
  try {
    const user = await authService.deleteProfilePicture(req.user._id);
    res.json({
      message: "Profile picture removed successfully",
      profileImage: "",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const getOwnImages = async (req, res) => {
  try {
    const result = await authService.getOwnImages(req.user._id);
    res.json({
      message: "Images retrieved successfully",
      profileImage: result.profileImage,
      count: result.images.length,
      images: result.images,
    });
  } catch (error) {
    res.status(404).json({ message: error.message });
  }
};

const uploadImages = async (req, res) => {
  try {
    const captionsInput = req.body?.captions ?? req.body?.caption;
    const result = await authService.addImages(
      req.user._id,
      req.uploadedImages,
      captionsInput
    );
    res.status(201).json({
      message: "Images uploaded successfully",
      count: result.images.length,
      images: result.images,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const updateImageCaption = async (req, res) => {
  try {
    const images = await authService.updateImageCaption(
      req.user._id,
      req.params.imageId,
      req.body?.caption
    );
    res.json({
      message: "Image caption updated successfully",
      images,
    });
  } catch (error) {
    const status = error.message === "Image not found" ? 404 : 400;
    res.status(status).json({ message: error.message });
  }
};

const deleteImage = async (req, res) => {
  try {
    const images = await authService.deleteImage(
      req.user._id,
      req.params.imageId
    );
    res.json({
      message: "Image deleted successfully",
      images,
    });
  } catch (error) {
    const status = error.statusCode || (error.message === "Image not found" ? 404 : 400);
    res.status(status).json({ message: error.message });
  }
};

/* ================= ADMIN / SUPER_ADMIN TARGET USER PROFILE & IMAGES ================= */

const updateUserProfile = async (req, res) => {
  try {
    const hasBody = req.body && Object.keys(req.body).length > 0;
    if (!hasBody && !req.file) {
      return res.status(400).json({ message: "No data provided" });
    }

    const user = await authService.updateUserProfileByAdmin(
      req.params.userId,
      req.body,
      req.file,
      req.user
    );
    res.json({
      message: "User profile updated successfully",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

const uploadUserProfilePicture = async (req, res) => {
  try {
    const user = await authService.updateUserPictureByAdmin(
      req.params.userId,
      req.file,
      req.user
    );
    res.json({
      message: "User profile picture updated successfully",
      profileImage: user.profileImage,
      user: formatProfileResponse(user),
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

const deleteUserProfilePicture = async (req, res) => {
  try {
    const user = await authService.deleteUserPictureByAdmin(
      req.params.userId,
      req.user
    );
    res.json({
      message: "User profile picture removed successfully",
      profileImage: "",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

const uploadUserImages = async (req, res) => {
  try {
    const captionsInput = req.body?.captions ?? req.body?.caption;
    const result = await authService.addUserImagesByAdmin(
      req.params.userId,
      req.uploadedImages,
      captionsInput,
      req.user
    );
    res.status(201).json({
      message: "User images uploaded successfully",
      count: result.images.length,
      images: result.images,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

const updateUserImageCaption = async (req, res) => {
  try {
    const images = await authService.updateUserImageCaptionByAdmin(
      req.params.userId,
      req.params.imageId,
      req.body?.caption,
      req.user
    );
    res.json({
      message: "User image caption updated successfully",
      images,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

const deleteUserImage = async (req, res) => {
  try {
    const images = await authService.deleteUserImageByAdmin(
      req.params.userId,
      req.params.imageId,
      req.user
    );
    res.json({
      message: "User image deleted successfully",
      images,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

module.exports = {
  // Public
  login,
  registerSuperAdmin,
  getPublicUserProfile,

  // Super Admin only
  registerUser,
  promoteToAdmin,
  demoteToUser,

  // Super Admin & Admin
  getAllUsers,
  getUserById,
  updateUserProfile,
  uploadUserProfilePicture,
  deleteUserProfilePicture,
  uploadUserImages,
  updateUserImageCaption,
  deleteUserImage,
  deactivateUser,
  activateUser,
  deleteUser,

  // All authenticated
  getOwnProfile,
  updateOwnProfile,
  uploadProfilePicture,
  deleteProfilePicture,
  getOwnImages,
  uploadImages,
  updateImageCaption,
  deleteImage,
};