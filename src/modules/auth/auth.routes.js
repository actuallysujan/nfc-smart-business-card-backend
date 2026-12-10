const express = require("express");
const router = express.Router();
const authController = require("./auth.controller");
const { protect } = require("../../middlewares/auth.middleware");
const {
  uploadProfilePicture,
  uploadOptionalProfilePicture,
  uploadGalleryImages,
  uploadVideo,
  uploadResume,
} = require("../../config/upload");

/* ================= PUBLIC ROUTES ================= */
router.post("/register-super-admin", authController.registerSuperAdmin);  //! This URL registers SUPER-ADMIN
router.post("/login", authController.login);
router.get("/public/users/:userId", authController.getPublicUserProfile);
router.get("/public/users/:userId/people", authController.getPublicPeopleProfile);
router.get("/public/users/:userId/developer", authController.getPublicDeveloperProfile);
router.post("/public/users/:userId/contact", authController.submitContactMessage);

/* ================= PROTECTED ROUTES (SUPER_ADMIN ONLY) ================= */
router.post("/register-user", protect(["SUPER_ADMIN"]), authController.registerUser);
router.patch("/users/:userId/promote", protect(["SUPER_ADMIN"]), authController.promoteToAdmin);
router.patch("/users/:userId/demote", protect(["SUPER_ADMIN"]), authController.demoteToUser);

/* ================= PROTECTED ROUTES (SUPER_ADMIN & ADMIN) ================= */
router.get("/users", protect(["SUPER_ADMIN", "ADMIN"]), authController.getAllUsers);
router.put("/users/:userId", protect(["SUPER_ADMIN", "ADMIN"]), uploadOptionalProfilePicture, authController.updateUserProfile);
router.get("/users/:userId/people", protect(["SUPER_ADMIN", "ADMIN"]), authController.getUserPeopleProfile);
router.put("/users/:userId/people", protect(["SUPER_ADMIN", "ADMIN"]), uploadOptionalProfilePicture, authController.updateUserPeopleProfile);
router.get("/users/:userId/developer", protect(["SUPER_ADMIN", "ADMIN"]), authController.getUserDeveloperProfile);
router.put("/users/:userId/developer", protect(["SUPER_ADMIN", "ADMIN"]), uploadOptionalProfilePicture, authController.updateUserDeveloperProfile);
router.post("/users/:userId/picture", protect(["SUPER_ADMIN", "ADMIN"]), uploadProfilePicture, authController.uploadUserProfilePicture);
router.put("/users/:userId/picture", protect(["SUPER_ADMIN", "ADMIN"]), uploadProfilePicture, authController.uploadUserProfilePicture);
router.delete("/users/:userId/picture", protect(["SUPER_ADMIN", "ADMIN"]), authController.deleteUserProfilePicture);
router.post("/users/:userId/images", protect(["SUPER_ADMIN", "ADMIN"]), uploadGalleryImages, authController.uploadUserImages);
router.post("/users/:userId/video", protect(["SUPER_ADMIN", "ADMIN"]), uploadVideo, authController.uploadUserGalleryVideo);
router.put("/users/:userId/video", protect(["SUPER_ADMIN", "ADMIN"]), uploadVideo, authController.uploadUserGalleryVideo);
router.patch("/users/:userId/images/:imageId", protect(["SUPER_ADMIN", "ADMIN"]), authController.updateUserImageCaption);
router.delete("/users/:userId/images/:imageId", protect(["SUPER_ADMIN", "ADMIN"]), authController.deleteUserImage);
router.post("/users/:userId/resume", protect(["SUPER_ADMIN", "ADMIN"]), uploadResume, authController.uploadUserResume);
router.put("/users/:userId/resume", protect(["SUPER_ADMIN", "ADMIN"]), uploadResume, authController.uploadUserResume);
router.delete("/users/:userId/resume", protect(["SUPER_ADMIN", "ADMIN"]), authController.deleteUserResume);
router.post("/users/:userId/projects/images", protect(["SUPER_ADMIN", "ADMIN"]), uploadGalleryImages, authController.uploadUserProjectImages);
router.patch("/users/:userId/reset-password", protect(["SUPER_ADMIN", "ADMIN"]), authController.resetUserPassword);
router.patch("/users/:userId/password", protect(["SUPER_ADMIN", "ADMIN"]), authController.resetUserPassword);
router.patch("/users/:userId/deactivate", protect(["SUPER_ADMIN", "ADMIN"]), authController.deactivateUser);
router.patch("/users/:userId/activate", protect(["SUPER_ADMIN", "ADMIN"]), authController.activateUser);
router.delete("/users/:userId", protect(["SUPER_ADMIN", "ADMIN"]), authController.deleteUser);

/* ================= PROTECTED ROUTES (ALL AUTHENTICATED USERS) ================= */
router.get("/users/:userId", protect(), authController.getUserById);
router.get("/profile", protect(), authController.getOwnProfile);
router.put("/profile", protect(), uploadOptionalProfilePicture, authController.updateOwnProfile);
router.get("/profile/people", protect(), authController.getOwnPeopleProfile);
router.put("/profile/people", protect(), uploadOptionalProfilePicture, authController.updateOwnPeopleProfile);
router.get("/profile/developer", protect(), authController.getOwnDeveloperProfile);
router.put("/profile/developer", protect(), uploadOptionalProfilePicture, authController.updateOwnDeveloperProfile);
router.patch("/profile/password", protect(), authController.changeOwnPassword);

/* ================= PROFILE PICTURE & IMAGES ================= */
router.post("/profile/picture", protect(), uploadProfilePicture, authController.uploadProfilePicture);
router.put("/profile/picture", protect(), uploadProfilePicture, authController.uploadProfilePicture);
router.delete("/profile/picture", protect(), authController.deleteProfilePicture);

router.get("/profile/images", protect(), authController.getOwnImages);
router.post("/profile/images", protect(), uploadGalleryImages, authController.uploadImages);
router.post("/profile/video", protect(), uploadVideo, authController.uploadGalleryVideo);
router.put("/profile/video", protect(), uploadVideo, authController.uploadGalleryVideo);
router.patch("/profile/images/:imageId", protect(), authController.updateImageCaption);
router.delete("/profile/images/:imageId", protect(), authController.deleteImage);

/* ================= RESUME, PROJECT ASSETS & CONTACT MESSAGES ================= */
router.post("/profile/resume", protect(), uploadResume, authController.uploadResume);
router.put("/profile/resume", protect(), uploadResume, authController.uploadResume);
router.delete("/profile/resume", protect(), authController.deleteResume);
router.post("/profile/projects/images", protect(), uploadGalleryImages, authController.uploadProjectImages);
router.get("/profile/messages", protect(), authController.getOwnMessages);
router.patch("/profile/messages/:messageId/read", protect(), authController.markMessageRead);
router.delete("/profile/messages/:messageId", protect(), authController.deleteOwnMessage);

module.exports = router;