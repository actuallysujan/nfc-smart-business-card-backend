const authService = require("./auth.service");
const { AppError } = require("../../utils/apiResponse");
const {
  sortExperience,
  sortEducation,
  sortProjects,
  computeRoleExperienceYears,
  buildPeopleView,
  buildDeveloperView,
} = require("../../utils/profileViews");

const formatProfileResponse = (user) => {
  const sortedExperience = sortExperience(user.experience || []);
  const { currentRoleExperienceYears, totalExperienceYears } =
    computeRoleExperienceYears(user, sortedExperience);

  return {
    userId: user.userId || user._id,
    fullName: user.name,
    lastName: user.lastName,
    email: user.email,
    defaultView: user.defaultView || "people",
    bio: user.bio,
    personalBio: user.personalBio || "",
    whatIDoInLife: user.whatIDoInLife || "",
    personalLocation: user.personalLocation || "",
    peopleTitle: user.peopleTitle || "",
    peopleRole: user.peopleRole || "",
    peopleMobileNumber: user.peopleMobileNumber || "",
    peopleEmail: user.peopleEmail || "",
    developerTitle: user.developerTitle || user.currentPosition || "",
    developerRole: user.developerRole || "",
    developerMobileNumber: user.developerMobileNumber || user.mobileNumber || "",
    developerEmail: user.developerEmail || user.email || "",
    valueStatement: user.valueStatement || "",
    location: user.location || "",
    availability: user.availability || "",
    whatImGoodAt: user.whatImGoodAt || "",
    nowLine: user.nowLine || "",
    mobileNumber: user.mobileNumber,
    permanentAddress: user.permanentAddress,
    profileImage: user.profileImage || "",
    resumeUrl: user.resumeUrl || "",
    resumeFilename: user.resumeFilename || "",
    currentRoleExperienceYears,
    totalExperienceYears,
    socialLinks: user.socialLinks || {},
    skills: user.skills || { development: [], design: [], tools: [] },
    images: authService.formatImages(user.images),
    projects: sortProjects(user.projects || []),
    role: user.role,
    currentPosition: user.currentPosition,
    experience: sortedExperience,
    education: sortEducation(user.education || []),
    testimonials: user.testimonials || [],
    howIWork: user.howIWork || [],
    articles: user.articles || [],
    experiments: user.experiments || [],
    seo: user.seo || { metaTitle: "", metaDescription: "", socialShareImage: "" },
    views: {
      people: buildPeopleView(user),
      developer: buildDeveloperView(user),
    },
    isActive: user.isActive,
    createdBy: user.createdBy,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

const formatBasicUser = (user) => ({
  userId: user.userId || user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

/* ================= PUBLIC ================= */
const login = async (req, res, next) => {
  try {
    const result = await authService.login(req.body);
    return res.json({
      message: "Login successful",
      token: result.token,
      user: formatBasicUser(result.user),
    });
  } catch (error) {
    return next(error);
  }
};

const registerSuperAdmin = async (req, res, next) => {
  try {
    const user = await authService.registerSuperAdmin(req.body);
    return res.status(201).json({
      message: "Super admin created successfully",
      user: formatBasicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

const getPublicUserProfile = async (req, res, next) => {
  try {
    const view = req.query?.view;
    const user = await authService.getPublicUserProfile(req.params.userId, view);
    return res.json({
      message: "Public profile retrieved successfully",
      ...(view ? { view: String(view).trim().toLowerCase() } : {}),
      user,
    });
  } catch (error) {
    return next(error);
  }
};

const getPublicPeopleProfile = async (req, res, next) => {
  try {
    const user = await authService.getPublicUserProfile(
      req.params.userId,
      "people"
    );
    return res.json({
      message: "Public people profile retrieved successfully",
      view: "people",
      user,
    });
  } catch (error) {
    return next(error);
  }
};

const getPublicDeveloperProfile = async (req, res, next) => {
  try {
    const user = await authService.getPublicUserProfile(
      req.params.userId,
      "developer"
    );
    return res.json({
      message: "Public developer profile retrieved successfully",
      view: "developer",
      user,
    });
  } catch (error) {
    return next(error);
  }
};

/* ================= PROTECTED (SUPER_ADMIN ONLY) ================= */

const registerUser = async (req, res, next) => {
  try {
    const user = await authService.registerUser(req.body, req.user._id);
    return res.status(201).json({
      message: "User registered successfully",
      user: formatBasicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

const promoteToAdmin = async (req, res, next) => {
  try {
    const user = await authService.promoteToAdmin(req.params.userId);
    return res.json({
      message: "User promoted to ADMIN successfully",
      user: formatBasicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

const demoteToUser = async (req, res, next) => {
  try {
    const user = await authService.demoteToUser(req.params.userId);
    return res.json({
      message: "User demoted to USER successfully",
      user: formatBasicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

/* ================= PROTECTED (SUPER_ADMIN & ADMIN) ================= */

const getAllUsers = async (req, res, next) => {
  try {
    const users = await authService.getAllUsers();
    return res.status(200).json({
      message: "Users retrieved successfully",
      count: users.length,
      users,
    });
  } catch (error) {
    return next(error);
  }
};

const getUserById = async (req, res, next) => {
  try {
    const user = await authService.getUserById(req.params.userId);

    if (req.user?.role === "USER") {
      if (user._id.toString() !== req.user._id.toString()) {
        throw new AppError("You can only access your own data.", {
          statusCode: 403,
          code: "FORBIDDEN_RESOURCE_ACCESS",
        });
      }
      if (!user.isActive) {
        throw new AppError("User not found.", {
          statusCode: 404,
          code: "USER_NOT_FOUND",
        });
      }
      return res.json({
        message: "User retrieved successfully",
        user: formatProfileResponse(user),
      });
    }

    return res.json({
      message: "User retrieved successfully",
      user,
    });
  } catch (error) {
    return next(error);
  }
};

const deactivateUser = async (req, res, next) => {
  try {
    const user = await authService.deactivateUser(req.params.userId, req.user);
    return res.json({
      message: "User deactivated successfully",
      user: {
        userId: user.userId || user._id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    return next(error);
  }
};

const activateUser = async (req, res, next) => {
  try {
    const user = await authService.activateUser(req.params.userId);
    return res.json({
      message: "User activated successfully",
      user: {
        userId: user.userId || user._id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    return next(error);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    const user = await authService.deleteUser(req.params.userId, req.user);
    return res.json({
      message: "User deleted permanently",
      deletedUser: {
        userId: user.userId || user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/* ================= PROTECTED (ALL AUTHENTICATED USERS) ================= */

const getOwnProfile = async (req, res, next) => {
  try {
    const user = await authService.getUserById(req.user._id);
    return res.json({
      message: "Profile retrieved successfully",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const updateOwnProfile = async (req, res, next) => {
  try {
    if (!req.user || !req.user._id) {
      throw new AppError("User not authenticated.", {
        statusCode: 401,
        code: "UNAUTHORIZED",
      });
    }

    const hasBody = req.body && Object.keys(req.body).length > 0;
    if (!hasBody && !req.file) {
      throw new AppError("Please provide at least one field or file to update.", {
        statusCode: 400,
        code: "NO_DATA_PROVIDED",
      });
    }

    const user = await authService.updateOwnProfile(
      req.user._id,
      req.body,
      req.file
    );
    return res.json({
      message: "Profile updated successfully",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const uploadProfilePicture = async (req, res, next) => {
  try {
    const user = await authService.updateProfilePicture(req.user._id, req.file);
    return res.json({
      message: "Profile picture updated successfully",
      profileImage: user.profileImage,
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const deleteProfilePicture = async (req, res, next) => {
  try {
    const user = await authService.deleteProfilePicture(req.user._id);
    return res.json({
      message: "Profile picture removed successfully",
      profileImage: "",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const getOwnImages = async (req, res, next) => {
  try {
    const result = await authService.getOwnImages(req.user._id);
    return res.json({
      message: "Images retrieved successfully",
      profileImage: result.profileImage,
      count: result.images.length,
      images: result.images,
    });
  } catch (error) {
    return next(error);
  }
};

const uploadImages = async (req, res, next) => {
  try {
    const captionsInput = req.body?.captions ?? req.body?.caption;
    const result = await authService.addImages(
      req.user._id,
      req.uploadedImages,
      captionsInput
    );
    return res.status(201).json({
      message: "Images uploaded successfully",
      count: result.images.length,
      images: result.images,
    });
  } catch (error) {
    return next(error);
  }
};

const updateImageCaption = async (req, res, next) => {
  try {
    const images = await authService.updateImageCaption(
      req.user._id,
      req.params.imageId,
      req.body?.caption
    );
    return res.json({
      message: "Image caption updated successfully",
      images,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteImage = async (req, res, next) => {
  try {
    const images = await authService.deleteImage(
      req.user._id,
      req.params.imageId
    );
    return res.json({
      message: "Image deleted successfully",
      images,
    });
  } catch (error) {
    return next(error);
  }
};

/* ================= ADMIN / SUPER_ADMIN TARGET USER PROFILE & IMAGES ================= */

const updateUserProfile = async (req, res, next) => {
  try {
    const hasBody = req.body && Object.keys(req.body).length > 0;
    if (!hasBody && !req.file) {
      throw new AppError("Please provide at least one field or file to update.", {
        statusCode: 400,
        code: "NO_DATA_PROVIDED",
      });
    }

    const user = await authService.updateUserProfileByAdmin(
      req.params.userId,
      req.body,
      req.file,
      req.user
    );
    return res.json({
      message: "User profile updated successfully",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const uploadUserProfilePicture = async (req, res, next) => {
  try {
    const user = await authService.updateUserPictureByAdmin(
      req.params.userId,
      req.file,
      req.user
    );
    return res.json({
      message: "User profile picture updated successfully",
      profileImage: user.profileImage,
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const deleteUserProfilePicture = async (req, res, next) => {
  try {
    const user = await authService.deleteUserPictureByAdmin(
      req.params.userId,
      req.user
    );
    return res.json({
      message: "User profile picture removed successfully",
      profileImage: "",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const uploadUserImages = async (req, res, next) => {
  try {
    const captionsInput = req.body?.captions ?? req.body?.caption;
    const result = await authService.addUserImagesByAdmin(
      req.params.userId,
      req.uploadedImages,
      captionsInput,
      req.user
    );
    return res.status(201).json({
      message: "User images uploaded successfully",
      count: result.images.length,
      images: result.images,
    });
  } catch (error) {
    return next(error);
  }
};

const updateUserImageCaption = async (req, res, next) => {
  try {
    const images = await authService.updateUserImageCaptionByAdmin(
      req.params.userId,
      req.params.imageId,
      req.body?.caption,
      req.user
    );
    return res.json({
      message: "User image caption updated successfully",
      images,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteUserImage = async (req, res, next) => {
  try {
    const images = await authService.deleteUserImageByAdmin(
      req.params.userId,
      req.params.imageId,
      req.user
    );
    return res.json({
      message: "User image deleted successfully",
      images,
    });
  } catch (error) {
    return next(error);
  }
};

/* ================= RESUME, PROJECT ASSETS & CONTACT FORM ================= */

const uploadResume = async (req, res, next) => {
  try {
    const user = await authService.updateResume(req.user._id, req.file);
    return res.json({
      message: "Resume uploaded successfully",
      resumeUrl: user.resumeUrl,
      resumeFilename: user.resumeFilename,
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const deleteResume = async (req, res, next) => {
  try {
    const user = await authService.deleteResume(req.user._id);
    return res.json({
      message: "Resume removed successfully",
      resumeUrl: "",
      resumeFilename: "",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const uploadUserResume = async (req, res, next) => {
  try {
    const user = await authService.updateUserResumeByAdmin(
      req.params.userId,
      req.file,
      req.user
    );
    return res.json({
      message: "User resume uploaded successfully",
      resumeUrl: user.resumeUrl,
      resumeFilename: user.resumeFilename,
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const deleteUserResume = async (req, res, next) => {
  try {
    const user = await authService.deleteUserResumeByAdmin(
      req.params.userId,
      req.user
    );
    return res.json({
      message: "User resume removed successfully",
      resumeUrl: "",
      resumeFilename: "",
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const uploadProjectImages = async (req, res, next) => {
  try {
    const uploaded = await authService.uploadProjectImages(
      req.user._id,
      req.uploadedImages
    );
    return res.status(201).json({
      message: "Project images uploaded successfully",
      count: uploaded.length,
      images: uploaded,
    });
  } catch (error) {
    return next(error);
  }
};

const uploadUserProjectImages = async (req, res, next) => {
  try {
    const uploaded = await authService.uploadUserProjectImagesByAdmin(
      req.params.userId,
      req.uploadedImages,
      req.user
    );
    return res.status(201).json({
      message: "User project images uploaded successfully",
      count: uploaded.length,
      images: uploaded,
    });
  } catch (error) {
    return next(error);
  }
};

const submitContactMessage = async (req, res, next) => {
  try {
    const saved = await authService.submitContactMessage(
      req.params.userId,
      req.body
    );
    return res.status(201).json({
      message: "Message sent successfully",
      contactMessage: {
        _id: saved._id,
        name: saved.name,
        email: saved.email,
        message: saved.message,
        createdAt: saved.createdAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

const getOwnMessages = async (req, res, next) => {
  try {
    const messages = await authService.getOwnMessages(req.user._id);
    return res.json({
      message: "Messages retrieved successfully",
      count: messages.length,
      messages,
    });
  } catch (error) {
    return next(error);
  }
};

const markMessageRead = async (req, res, next) => {
  try {
    const updated = await authService.markMessageRead(
      req.user._id,
      req.params.messageId
    );
    return res.json({
      message: "Message marked as read",
      contactMessage: updated,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteOwnMessage = async (req, res, next) => {
  try {
    await authService.deleteOwnMessage(req.user._id, req.params.messageId);
    return res.json({
      message: "Message deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
};

const uploadGalleryVideo = async (req, res, next) => {
  try {
    const result = await authService.addVideo(
      req.user._id,
      req.file,
      req.body?.caption
    );
    return res.status(201).json({
      message: "Video uploaded successfully",
      count: result.images.length,
      images: result.images,
    });
  } catch (error) {
    return next(error);
  }
};

const uploadUserGalleryVideo = async (req, res, next) => {
  try {
    const result = await authService.addUserVideoByAdmin(
      req.params.userId,
      req.file,
      req.body?.caption,
      req.user
    );
    return res.status(201).json({
      message: "User video uploaded successfully",
      count: result.images.length,
      images: result.images,
    });
  } catch (error) {
    return next(error);
  }
};

const getOwnPeopleProfile = async (req, res, next) => {
  try {
    const user = await authService.getUserById(req.user._id);
    return res.json({
      message: "People profile retrieved successfully",
      view: "people",
      profile: buildPeopleView(user),
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const updateOwnPeopleProfile = async (req, res, next) => {
  try {
    const user = await authService.updatePeopleProfile(
      req.user._id,
      req.body,
      req.file
    );
    return res.json({
      message: "People profile updated successfully",
      view: "people",
      profile: buildPeopleView(user),
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const getOwnDeveloperProfile = async (req, res, next) => {
  try {
    const user = await authService.getUserById(req.user._id);
    return res.json({
      message: "Developer profile retrieved successfully",
      view: "developer",
      profile: buildDeveloperView(user),
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const updateOwnDeveloperProfile = async (req, res, next) => {
  try {
    const user = await authService.updateDeveloperProfile(
      req.user._id,
      req.body,
      req.file
    );
    return res.json({
      message: "Developer profile updated successfully",
      view: "developer",
      profile: buildDeveloperView(user),
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const getUserPeopleProfile = async (req, res, next) => {
  try {
    const user = await authService.getUserById(req.params.userId);
    return res.json({
      message: "User people profile retrieved successfully",
      view: "people",
      profile: buildPeopleView(user),
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const updateUserPeopleProfile = async (req, res, next) => {
  try {
    const user = await authService.updateUserPeopleProfileByAdmin(
      req.params.userId,
      req.body,
      req.file,
      req.user
    );
    return res.json({
      message: "User people profile updated successfully",
      view: "people",
      profile: buildPeopleView(user),
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const getUserDeveloperProfile = async (req, res, next) => {
  try {
    const user = await authService.getUserById(req.params.userId);
    return res.json({
      message: "User developer profile retrieved successfully",
      view: "developer",
      profile: buildDeveloperView(user),
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const updateUserDeveloperProfile = async (req, res, next) => {
  try {
    const user = await authService.updateUserDeveloperProfileByAdmin(
      req.params.userId,
      req.body,
      req.file,
      req.user
    );
    return res.json({
      message: "User developer profile updated successfully",
      view: "developer",
      profile: buildDeveloperView(user),
      user: formatProfileResponse(user),
    });
  } catch (error) {
    return next(error);
  }
};

const changeOwnPassword = async (req, res, next) => {
  try {
    const user = await authService.changeOwnPassword(req.user._id, req.body);
    return res.json({
      message: "Password changed successfully",
      user: formatBasicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

const resetUserPassword = async (req, res, next) => {
  try {
    const user = await authService.resetUserPasswordByAdmin(
      req.params.userId,
      req.body,
      req.user
    );
    return res.json({
      message: "User password reset successfully",
      user: formatBasicUser(user),
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  // Public
  login,
  registerSuperAdmin,
  getPublicUserProfile,
  getPublicPeopleProfile,
  getPublicDeveloperProfile,
  submitContactMessage,

  // Super Admin only
  registerUser,
  promoteToAdmin,
  demoteToUser,

  // Super Admin & Admin
  getAllUsers,
  getUserById,
  updateUserProfile,
  getUserPeopleProfile,
  updateUserPeopleProfile,
  getUserDeveloperProfile,
  updateUserDeveloperProfile,
  resetUserPassword,
  uploadUserProfilePicture,
  deleteUserProfilePicture,
  uploadUserImages,
  uploadUserGalleryVideo,
  updateUserImageCaption,
  deleteUserImage,
  uploadUserResume,
  deleteUserResume,
  uploadUserProjectImages,
  deactivateUser,
  activateUser,
  deleteUser,

  // All authenticated
  getOwnProfile,
  updateOwnProfile,
  changeOwnPassword,
  getOwnPeopleProfile,
  updateOwnPeopleProfile,
  getOwnDeveloperProfile,
  updateOwnDeveloperProfile,
  uploadProfilePicture,
  deleteProfilePicture,
  getOwnImages,
  uploadImages,
  uploadGalleryVideo,
  updateImageCaption,
  deleteImage,
  uploadResume,
  deleteResume,
  uploadProjectImages,
  getOwnMessages,
  markMessageRead,
  deleteOwnMessage,
};
