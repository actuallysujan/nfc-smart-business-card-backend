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
const { canManageRole } = require("../../config/permissions.config");
const { sanitizeText } = require("../../middlewares/sanitize.middleware");
const { AppError } = require("../../utils/apiResponse");
const {
  sanitizeUrlString,
  sanitizeSocialLinks,
  sanitizeSkills,
  sanitizeSeo,
  sanitizeDeveloperTheme,
  sanitizeProjects,
  sanitizeTestimonials,
  sanitizeHowIWork,
  sanitizeArticles,
  sanitizeExperiments,
} = require("../../utils/portfolioSanitizers");
const {
  formatMediaItems,
  sortExperience,
  sortEducation,
  sortProjects,
  computeRoleExperienceYears,
  buildPeopleView,
  buildDeveloperView,
} = require("../../utils/profileViews");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createServiceError = (
  message,
  statusCode = 400,
  code = "BAD_REQUEST",
  fields = null
) => new AppError(message, { statusCode, code, fields });

const throwValidationErrors = (fields, message = "Validation failed.") => {
  throw new AppError(message, {
    statusCode: 422,
    code: "VALIDATION_ERROR",
    fields,
  });
};

const validateRegistrationInput = (
  { name, email, password, role } = {},
  allowedRoles = null
) => {
  const fields = {};
  const cleanName = sanitizeText(name, { maxLength: 100 });
  if (!cleanName) {
    fields.name = "Name is required.";
  }

  let normalizedEmail = "";
  if (typeof email !== "string" || !email.trim()) {
    fields.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    fields.email = "Please enter a valid email address.";
  } else {
    normalizedEmail = email.trim().toLowerCase();
  }

  if (typeof password !== "string" || !password) {
    fields.password = "Password is required.";
  } else if (password.length < 6) {
    fields.password = "Password must be at least 6 characters.";
  }

  if (allowedRoles && role !== undefined && !allowedRoles.includes(role)) {
    fields.role = `Role must be one of: ${allowedRoles.join(", ")}.`;
  }

  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please fix the highlighted fields.");
  }

  return { cleanName, normalizedEmail, validPassword: password };
};

const parseYearsInput = (rawValue, fieldKey, label, fields) => {
  if (rawValue === null || rawValue === "") {
    return null;
  }
  if (typeof rawValue === "boolean" || typeof rawValue === "object") {
    fields[fieldKey] = `${label} must be a number between 0 and 80.`;
    return undefined;
  }
  const normalized =
    typeof rawValue === "string" ? rawValue.trim() : rawValue;
  if (normalized === "") return null;
  const years = Number(normalized);
  if (!Number.isFinite(years) || years < 0 || years > 80) {
    fields[fieldKey] = `${label} must be a number between 0 and 80.`;
    return undefined;
  }
  return years;
};

const sanitizeExperienceList = (items) => {
  const fields = {};
  const sanitized = items.map((item, idx) => {
    if (!item || typeof item !== "object") {
      fields[`experience.${idx}`] = "Experience entry must be an object.";
      return null;
    }
    const company = sanitizeText(item.company, { maxLength: 150 });
    const position = sanitizeText(item.position, { maxLength: 150 });
    if (!company) fields[`experience.${idx}.company`] = "Company is required.";
    if (!position) fields[`experience.${idx}.position`] = "Position is required.";
    return {
      company,
      position,
      ...(item.type !== undefined && {
        type: sanitizeText(item.type, { maxLength: 60 }),
      }),
      ...(item.location !== undefined && {
        location: sanitizeText(item.location, { maxLength: 150 }),
      }),
      ...(item.startDate !== undefined && { startDate: item.startDate }),
      ...(item.endDate !== undefined && { endDate: item.endDate }),
      ...(item.impact !== undefined && {
        impact: sanitizeText(item.impact, { maxLength: 300 }),
      }),
      ...(item.description !== undefined && {
        description: sanitizeText(item.description, { maxLength: 4000 }),
      }),
      ...(item.tags !== undefined && {
        tags: (Array.isArray(item.tags)
          ? item.tags
          : String(item.tags || "").split(",")
        )
          .slice(0, 20)
          .map((t) => sanitizeText(String(t || ""), { maxLength: 60 }))
          .filter(Boolean),
      }),
      ...(item.isCurrent !== undefined && { isCurrent: Boolean(item.isCurrent) }),
    };
  });

  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please check the experience entries.");
  }
  return sanitized;
};

const sanitizeEducationList = (items) => {
  const fields = {};
  const sanitized = items.map((item, idx) => {
    if (!item || typeof item !== "object") {
      fields[`education.${idx}`] = "Education entry must be an object.";
      return null;
    }
    const institution = sanitizeText(item.institution, { maxLength: 150 });
    const degree = sanitizeText(item.degree, { maxLength: 150 });
    if (!institution) {
      fields[`education.${idx}.institution`] = "Institution is required.";
    }
    if (!degree) {
      fields[`education.${idx}.degree`] = "Degree is required.";
    }
    return {
      institution,
      degree,
      ...(item.entryType !== undefined && {
        entryType: sanitizeText(item.entryType, { maxLength: 60 }),
      }),
      ...(item.fieldOfStudy !== undefined && {
        fieldOfStudy: sanitizeText(item.fieldOfStudy, { maxLength: 150 }),
      }),
      ...(item.credentialUrl !== undefined && {
        credentialUrl: sanitizeUrlString(item.credentialUrl),
      }),
      ...(item.startDate !== undefined && { startDate: item.startDate }),
      ...(item.endDate !== undefined && { endDate: item.endDate }),
      ...(item.description !== undefined && {
        description: sanitizeText(item.description, { maxLength: 1000 }),
      }),
    };
  });

  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please check the education entries.");
  }
  return sanitized;
};

const formatImages = (images = []) => formatMediaItems(images);

const parseArrayField = (value, fieldKey, label) => {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      throwValidationErrors(
        { [fieldKey]: `${label} must be a valid JSON array.` },
        `Invalid ${label.toLowerCase()} format.`
      );
    }
  }
  if (!Array.isArray(parsed)) {
    throwValidationErrors(
      { [fieldKey]: `${label} must be an array.` },
      `Invalid ${label.toLowerCase()} format.`
    );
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

const login = async ({ email, password } = {}) => {
  const fields = {};
  let normalizedEmail = "";

  if (typeof email !== "string" || !email.trim()) {
    fields.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    fields.email = "Please enter a valid email address.";
  } else {
    normalizedEmail = email.trim().toLowerCase();
  }

  if (typeof password !== "string" || !password) {
    fields.password = "Password is required.";
  }

  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please enter your email and password.");
  }

  const user = await authRepo.findByEmail(normalizedEmail);
  if (!user) {
    throw createServiceError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS"
    );
  }

  if (!user.isActive) {
    throw createServiceError(
      "Your account has been deactivated.",
      403,
      "ACCOUNT_DEACTIVATED"
    );
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw createServiceError(
      "Invalid email or password.",
      401,
      "INVALID_CREDENTIALS"
    );
  }

  if (!process.env.JWT_SECRET) {
    throw createServiceError(
      "Server authentication is not configured.",
      500,
      "SERVER_CONFIG_ERROR"
    );
  }

  const token = jwt.sign(
    { userId: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "7d", algorithm: "HS256" }
  );

  return { token, user };
};

const registerSuperAdmin = async (data = {}) => {
  if (process.env.SUPER_ADMIN_SETUP_KEY) {
    if (data.setupKey !== process.env.SUPER_ADMIN_SETUP_KEY) {
      throw createServiceError(
        "Invalid super admin setup key.",
        403,
        "INVALID_SETUP_KEY",
        { setupKey: "Invalid setup key." }
      );
    }
  }

  const { cleanName, normalizedEmail, validPassword } =
    validateRegistrationInput(data);

  const existing = await authRepo.findByEmail(normalizedEmail);
  if (existing) {
    throw createServiceError(
      "Email already registered.",
      409,
      "EMAIL_ALREADY_REGISTERED",
      { email: "Email already registered." }
    );
  }

  const hashed = await bcrypt.hash(validPassword, 10);

  return authRepo.createUser({
    name: cleanName,
    email: normalizedEmail,
    password: hashed,
    role: "SUPER_ADMIN",
  });
};

const registerUser = async (data = {}, createdByUserId) => {
  const { cleanName, normalizedEmail, validPassword } =
    validateRegistrationInput(data, ["USER", "ADMIN"]);

  const existing = await authRepo.findByEmail(normalizedEmail);
  if (existing) {
    throw createServiceError(
      "Email already registered.",
      409,
      "EMAIL_ALREADY_REGISTERED",
      { email: "Email already registered." }
    );
  }

  const hashed = await bcrypt.hash(validPassword, 10);

  return authRepo.createUser({
    name: cleanName,
    email: normalizedEmail,
    password: hashed,
    role: data.role || "USER",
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

const formatPublicProfile = (user) => {
  const sortedExperience = sortExperience(user.experience || []);
  const { currentRoleExperienceYears, totalExperienceYears } =
    computeRoleExperienceYears(user, sortedExperience);

  return {
    userId: user.userId || user._id,
    name: user.name,
    fullName: user.name,
    lastName: user.lastName || "",
    email: user.email,
    defaultView: user.defaultView || "people",
    bio: user.bio || "",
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
    mobileNumber: user.mobileNumber || "",
    permanentAddress: user.permanentAddress || "",
    profileImage: user.profileImage || "",
    resumeUrl: user.resumeUrl || "",
    resumeFilename: user.resumeFilename || "",
    currentRoleExperienceYears,
    totalExperienceYears,
    socialLinks: user.socialLinks || {},
    skills: user.skills || { development: [], design: [], tools: [] },
    images: formatImages(user.images),
    projects: sortProjects(user.projects || []),
    currentPosition: user.currentPosition || "",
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
  };
};

const getUserById = async (userId) => {
  if (!isValidUserIdentifier(userId)) {
    throw createServiceError("Invalid user ID format.", 400, "INVALID_USER_ID");
  }
  const user = await authRepo.findByUserIdentifier(userId);
  if (!user) throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  return user;
};

const getPublicUserProfile = async (userId, viewMode = null) => {
  const user = await getUserById(userId);
  if (!user.isActive) {
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  if (viewMode !== null && viewMode !== undefined && viewMode !== "") {
    const normalizedView = String(viewMode).trim().toLowerCase();
    if (normalizedView === "people") {
      return buildPeopleView(user);
    }
    if (normalizedView === "developer") {
      return buildDeveloperView(user);
    }
    throw createServiceError(
      "View must be either 'people' or 'developer'.",
      400,
      "INVALID_VIEW"
    );
  }

  return formatPublicProfile(user);
};

const promoteToAdmin = async (userId) => {
  const user = await getUserById(userId);

  if (user.role === "SUPER_ADMIN") {
    throw createServiceError(
      "Cannot modify a super admin role.",
      403,
      "PROTECTED_ROLE"
    );
  }

  if (user.role === "ADMIN") {
    throw createServiceError(
      "User already has the ADMIN role.",
      409,
      "ROLE_ALREADY_ASSIGNED"
    );
  }

  return authRepo.updateUserRole(user._id, "ADMIN");
};

const demoteToUser = async (userId) => {
  const user = await getUserById(userId);

  if (user.role === "SUPER_ADMIN") {
    throw createServiceError(
      "Cannot modify a super admin role.",
      403,
      "PROTECTED_ROLE"
    );
  }

  if (user.role === "USER") {
    throw createServiceError(
      "User already has the USER role.",
      409,
      "ROLE_ALREADY_ASSIGNED"
    );
  }

  return authRepo.updateUserRole(user._id, "USER");
};

const deactivateUser = async (userId, currentActor) => {
  const user = await getUserById(userId);
  const currentUserId = currentActor?._id || currentActor;
  const actorRole = currentActor?.role;

  if (user.role === "SUPER_ADMIN") {
    throw createServiceError(
      "Cannot deactivate a super admin account.",
      403,
      "PROTECTED_ROLE"
    );
  }

  if (actorRole && !canManageRole(actorRole, user.role)) {
    throw createServiceError(
      "You do not have permission to deactivate this user.",
      403,
      "FORBIDDEN"
    );
  }

  if (user._id.toString() === currentUserId.toString()) {
    throw createServiceError(
      "You cannot deactivate your own account.",
      400,
      "SELF_ACTION_NOT_ALLOWED"
    );
  }

  return authRepo.updateUserStatus(user._id, false);
};

const activateUser = async (userId) => {
  const user = await getUserById(userId);

  return authRepo.updateUserStatus(user._id, true);
};

const deleteUser = async (userId, currentActor) => {
  const user = await getUserById(userId);
  const currentUserId = currentActor?._id || currentActor;
  const actorRole = currentActor?.role;

  if (user.role === "SUPER_ADMIN") {
    throw createServiceError(
      "Cannot delete a super admin account.",
      403,
      "PROTECTED_ROLE"
    );
  }

  if (actorRole && !canManageRole(actorRole, user.role)) {
    throw createServiceError(
      "You do not have permission to delete this user.",
      403,
      "FORBIDDEN"
    );
  }

  if (user._id.toString() === currentUserId.toString()) {
    throw createServiceError(
      "You cannot delete your own account.",
      400,
      "SELF_ACTION_NOT_ALLOWED"
    );
  }

  const deletedUser = await authRepo.deleteUser(user._id);

  await deleteStoredImage(user.profileImagePublicId, user.profileImage);
  await deleteStoredImage(user.resumePublicId, user.resumeUrl);
  if (Array.isArray(user.images) && user.images.length > 0) {
    await Promise.all(
      user.images.map((img) => deleteStoredImage(img.publicId, img.url))
    );
  }
  if (Array.isArray(user.projects) && user.projects.length > 0) {
    const projectCleanup = [];
    for (const proj of user.projects) {
      projectCleanup.push(deleteStoredImage(proj.coverImagePublicId, proj.coverImage));
      for (const s of proj.screenshots || []) {
        projectCleanup.push(deleteStoredImage(s.publicId, s.url));
      }
      for (const f of proj.finalUiImages || []) {
        projectCleanup.push(deleteStoredImage(f.publicId, f.url));
      }
    }
    await Promise.all(projectCleanup);
  }
  await authRepo.deleteContactMessagesByRecipient(user._id);

  return deletedUser;
};

const cleanupUploadedFiles = async (files = []) => {
  await cleanupUnsavedFiles(files);
};

const ensureCanEditUser = async (targetUserId, actorUser) => {
  const targetUser = await getUserById(targetUserId);

  if (
    actorUser &&
    targetUser._id.toString() !== actorUser._id.toString() &&
    !canManageRole(actorUser.role, targetUser.role)
  ) {
    throw createServiceError(
      "You do not have permission to modify this user profile.",
      403,
      "FORBIDDEN"
    );
  }

  return targetUser;
};

const validateOptionalViewEmail = (value, fieldKey, label, fields) => {
  if (typeof value !== "string") {
    fields[fieldKey] = `${label} must be text.`;
    return undefined;
  }
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return "";
  if (trimmed.length > 150 || !EMAIL_PATTERN.test(trimmed)) {
    fields[fieldKey] = `Please enter a valid ${label.toLowerCase()}.`;
    return undefined;
  }
  return trimmed;
};

const mergeProfileViewInputs = (rawData = {}) => {
  const hasPeopleObj = rawData.people !== undefined;
  const hasDevObj = rawData.developer !== undefined;
  if (!hasPeopleObj && !hasDevObj) return rawData;

  const peoplePayload = hasPeopleObj
    ? buildPeopleUpdatePayload(parseSectionObject(rawData.people))
    : {};
  const devPayload = hasDevObj
    ? buildDeveloperUpdatePayload(parseSectionObject(rawData.developer))
    : {};

  const { people: _ignoredPeople, developer: _ignoredDeveloper, ...rest } = rawData;

  const hasSocialMerge = Boolean(peoplePayload.socialLinks || devPayload.socialLinks);
  const mergedSocialLinks = hasSocialMerge
    ? {
        ...(peoplePayload.socialLinks || {}),
        ...(devPayload.socialLinks || {}),
        ...parseSectionObject(rawData.socialLinks),
      }
    : rawData.socialLinks;

  return {
    ...peoplePayload,
    ...devPayload,
    ...rest,
    ...(mergedSocialLinks !== undefined ? { socialLinks: mergedSocialLinks } : {}),
  };
};

const updateOwnProfile = async (
  userId,
  rawData = {},
  file = null,
  { allowEmail = false } = {}
) => {
  const data = mergeProfileViewInputs(rawData);
  const {
    name,
    lastName,
    email,
    bio,
    personalBio,
    whatIDoInLife,
    personalLocation,
    peopleTitle,
    peopleRole,
    peopleMobileNumber,
    personalMobileNumber,
    peoplePhone,
    personalPhone,
    peopleEmail,
    personalEmail,
    developerTitle,
    developerRole,
    developerMobileNumber,
    developerPhone,
    developerEmail,
    defaultView,
    currentRoleExperienceYears,
    totalExperienceYears,
    valueStatement,
    location,
    availability,
    whatImGoodAt,
    nowLine,
    mobileNumber,
    permanentAddress,
    currentPosition,
    socialLinks,
    skills,
    projects,
    experience,
    education,
    testimonials,
    howIWork,
    articles,
    experiments,
    seo,
    developerTheme,
  } = data;

  const fields = {};
  const updateData = {};

  const resolvedPeopleMobile =
    peopleMobileNumber ?? personalMobileNumber ?? peoplePhone ?? personalPhone;
  const resolvedPeopleEmail = peopleEmail ?? personalEmail;
  const resolvedDevMobile = developerMobileNumber ?? developerPhone;

  if (name !== undefined) {
    const cleanName = sanitizeText(name, { maxLength: 100 });
    if (!cleanName) fields.name = "Name cannot be empty.";
    else updateData.name = cleanName;
  }
  if (bio !== undefined) {
    if (typeof bio !== "string") {
      fields.bio = "Bio must be text.";
    } else if (bio.trim().length > 1500) {
      fields.bio = "Bio must be 1500 characters or fewer.";
    } else {
      updateData.bio = sanitizeText(bio, { maxLength: 1500 });
    }
  }
  if (personalBio !== undefined) {
    if (typeof personalBio !== "string") {
      fields.personalBio = "Personal bio must be text.";
    } else if (personalBio.trim().length > 1500) {
      fields.personalBio = "Personal bio must be 1500 characters or fewer.";
    } else {
      updateData.personalBio = sanitizeText(personalBio, { maxLength: 1500 });
    }
  }
  if (whatIDoInLife !== undefined) {
    updateData.whatIDoInLife = sanitizeText(whatIDoInLife, { maxLength: 200 });
  }
  if (personalLocation !== undefined) {
    updateData.personalLocation = sanitizeText(personalLocation, { maxLength: 150 });
  }
  if (peopleTitle !== undefined) {
    updateData.peopleTitle = sanitizeText(peopleTitle, { maxLength: 150 });
  }
  if (peopleRole !== undefined) {
    updateData.peopleRole = sanitizeText(peopleRole, { maxLength: 150 });
  }
  if (resolvedPeopleMobile !== undefined) {
    updateData.peopleMobileNumber = sanitizeText(resolvedPeopleMobile, {
      maxLength: 30,
    });
  }
  if (resolvedPeopleEmail !== undefined) {
    const cleanPeopleEmail = validateOptionalViewEmail(
      resolvedPeopleEmail,
      "peopleEmail",
      "People View email address",
      fields
    );
    if (cleanPeopleEmail !== undefined) {
      updateData.peopleEmail = cleanPeopleEmail;
    }
  }
  if (developerTitle !== undefined) {
    updateData.developerTitle = sanitizeText(developerTitle, { maxLength: 150 });
  }
  if (developerRole !== undefined) {
    updateData.developerRole = sanitizeText(developerRole, { maxLength: 150 });
  }
  if (resolvedDevMobile !== undefined) {
    updateData.developerMobileNumber = sanitizeText(resolvedDevMobile, {
      maxLength: 30,
    });
  }
  if (developerEmail !== undefined) {
    const cleanDevEmail = validateOptionalViewEmail(
      developerEmail,
      "developerEmail",
      "Developer View email address",
      fields
    );
    if (cleanDevEmail !== undefined) {
      updateData.developerEmail = cleanDevEmail;
    }
  }
  if (defaultView !== undefined) {
    if (defaultView !== "people" && defaultView !== "developer") {
      fields.defaultView = "Default view must be 'people' or 'developer'.";
    } else {
      updateData.defaultView = defaultView;
    }
  }
  if (currentRoleExperienceYears !== undefined) {
    const parsed = parseYearsInput(
      currentRoleExperienceYears,
      "currentRoleExperienceYears",
      "Current role experience years",
      fields
    );
    if (parsed !== undefined) updateData.currentRoleExperienceYears = parsed;
  }
  if (totalExperienceYears !== undefined) {
    const parsed = parseYearsInput(
      totalExperienceYears,
      "totalExperienceYears",
      "Total experience years",
      fields
    );
    if (parsed !== undefined) updateData.totalExperienceYears = parsed;
  }
  if (valueStatement !== undefined) {
    updateData.valueStatement = sanitizeText(valueStatement, { maxLength: 300 });
  }
  if (location !== undefined) {
    updateData.location = sanitizeText(location, { maxLength: 150 });
  }
  if (availability !== undefined) {
    updateData.availability = sanitizeText(availability, { maxLength: 120 });
  }
  if (whatImGoodAt !== undefined) {
    updateData.whatImGoodAt = sanitizeText(whatImGoodAt, { maxLength: 300 });
  }
  if (nowLine !== undefined) {
    updateData.nowLine = sanitizeText(nowLine, { maxLength: 300 });
  }
  if (lastName !== undefined) {
    updateData.lastName = sanitizeText(lastName, { maxLength: 100 });
  }
  if (mobileNumber !== undefined) {
    const cleanMobile = sanitizeText(mobileNumber, { maxLength: 30 });
    updateData.mobileNumber = cleanMobile;
    if (resolvedDevMobile === undefined) {
      updateData.developerMobileNumber = cleanMobile;
    }
  }
  if (permanentAddress !== undefined) {
    updateData.permanentAddress = sanitizeText(permanentAddress, { maxLength: 300 });
  }
  if (currentPosition !== undefined) {
    const cleanPosition = sanitizeText(currentPosition, { maxLength: 150 });
    updateData.currentPosition = cleanPosition;
    if (developerTitle === undefined) {
      updateData.developerTitle = cleanPosition;
    }
  }

  if (allowEmail && email !== undefined) {
    if (typeof email !== "string" || !EMAIL_PATTERN.test(email.trim())) {
      fields.email = "Please enter a valid email address.";
    } else {
      updateData.email = email.trim().toLowerCase();
    }
  }

  if (Object.keys(fields).length > 0) {
    if (file) await cleanupUploadedFiles([file]);
    throwValidationErrors(fields, "Please fix the highlighted profile fields.");
  }

  if (updateData.email) {
    const existingWithEmail = await authRepo.findByEmail(updateData.email);
    if (
      existingWithEmail &&
      existingWithEmail._id.toString() !== userId.toString()
    ) {
      if (file) await cleanupUploadedFiles([file]);
      throw createServiceError(
        "Email already registered.",
        409,
        "EMAIL_ALREADY_REGISTERED",
        { email: "Email already registered." }
      );
    }
  }

  const structuredParsers = [
    ["experience", experience, () => sanitizeExperienceList(parseArrayField(experience, "experience", "Experience"))],
    ["education", education, () => sanitizeEducationList(parseArrayField(education, "education", "Education"))],
    ["skills", skills, () => sanitizeSkills(skills)],
    ["projects", projects, () => sanitizeProjects(projects)],
    ["testimonials", testimonials, () => sanitizeTestimonials(testimonials)],
    ["howIWork", howIWork, () => sanitizeHowIWork(howIWork)],
    ["articles", articles, () => sanitizeArticles(articles)],
    ["experiments", experiments, () => sanitizeExperiments(experiments)],
    ["seo", seo, () => sanitizeSeo(seo)],
  ];

  for (const [key, rawVal, parseFn] of structuredParsers) {
    if (rawVal !== undefined) {
      try {
        updateData[key] = parseFn();
      } catch (err) {
        if (file) await cleanupUploadedFiles([file]);
        throw err;
      }
    }
  }

  if (socialLinks !== undefined) {
    try {
      const cleanLinks = sanitizeSocialLinks(socialLinks);
      for (const [k, v] of Object.entries(cleanLinks)) {
        updateData[`socialLinks.${k}`] = v;
      }
    } catch (err) {
      if (file) await cleanupUploadedFiles([file]);
      throw err;
    }
  }

  if (developerTheme !== undefined) {
    try {
      const cleanTheme = sanitizeDeveloperTheme(developerTheme);
      for (const [k, v] of Object.entries(cleanTheme)) {
        updateData[`developerTheme.${k}`] = v;
      }
    } catch (err) {
      if (file) await cleanupUploadedFiles([file]);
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
      throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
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
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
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
    throw createServiceError(
      "Please select a profile picture file to upload.",
      400,
      "FILE_REQUIRED",
      { profileImage: "Profile picture file is required." }
    );
  }
  return updateOwnProfile(userId, {}, file);
};

const deleteProfilePicture = async (userId) => {
  const existingUser = await authRepo.findById(userId);
  if (!existingUser) {
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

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
  if (!user) {
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  return {
    profileImage: user.profileImage || "",
    images: formatImages(user.images),
  };
};

const addImages = async (userId, files = [], captionsInput) => {
  if (!Array.isArray(files) || files.length === 0) {
    throw createServiceError(
      "Please select at least one image file to upload.",
      400,
      "FILE_REQUIRED",
      { images: "At least one image file is required." }
    );
  }

  const existingUser = await authRepo.findById(userId);
  if (!existingUser) {
    await cleanupUploadedFiles(files);
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  const captions = parseCaptions(captionsInput);
  const uploadedDocs = await Promise.all(
    files.map(async (file, index) => {
      const { url, publicId } = await saveUploadedFile(
        file,
        "images",
        existingUser._id
      );
      const rawCaption =
        captions[index] !== undefined
          ? String(captions[index])
          : captions.length === 1
            ? String(captions[0])
            : "";

      return {
        url,
        publicId,
        mediaType: "image",
        caption: sanitizeText(rawCaption, { maxLength: 200 }),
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
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  return {
    user,
    images: formatImages(user.images),
  };
};

const updateImageCaption = async (userId, imageId, caption) => {
  if (!mongoose.Types.ObjectId.isValid(imageId)) {
    throw createServiceError("Invalid image ID format.", 400, "INVALID_IMAGE_ID");
  }
  if (typeof caption !== "string") {
    throwValidationErrors(
      { caption: "Caption must be a text string." },
      "Invalid caption."
    );
  }
  if (caption.trim().length > 200) {
    throwValidationErrors(
      { caption: "Caption must be 200 characters or fewer." },
      "Caption is too long."
    );
  }

  const user = await authRepo.updateUserImageCaption(
    userId,
    imageId,
    sanitizeText(caption, { maxLength: 200 })
  );
  if (!user) {
    throw createServiceError("Image not found.", 404, "IMAGE_NOT_FOUND");
  }

  return formatImages(user.images);
};

const deleteImage = async (userId, imageId) => {
  if (!mongoose.Types.ObjectId.isValid(imageId)) {
    throw createServiceError("Invalid image ID format.", 400, "INVALID_IMAGE_ID");
  }

  const existingUser = await authRepo.findById(userId);
  if (!existingUser) {
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  const targetImage = existingUser.images?.id(imageId);
  if (!targetImage) {
    throw createServiceError("Image not found.", 404, "IMAGE_NOT_FOUND");
  }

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

const updateResume = async (userId, file) => {
  if (!file) {
    throw createServiceError(
      "Please select a PDF resume file to upload.",
      400,
      "FILE_REQUIRED",
      { resume: "Resume PDF file is required." }
    );
  }

  const existingUser = await authRepo.findById(userId);
  if (!existingUser) {
    await cleanupUploadedFiles([file]);
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  const uploaded = await saveUploadedFile(file, "resumes", existingUser._id);
  const previousResumePublicId = existingUser.resumePublicId || "";
  const previousResumeUrl = existingUser.resumeUrl || "";

  let user;
  try {
    user = await authRepo.updateUserProfile(userId, {
      resumeUrl: uploaded.url,
      resumePublicId: uploaded.publicId,
      resumeFilename: sanitizeText(file.originalname || "resume.pdf", { maxLength: 150 }),
    });
  } catch (err) {
    await deleteStoredImage(uploaded.publicId, uploaded.url);
    throw err;
  }

  if (
    (previousResumePublicId || previousResumeUrl) &&
    previousResumePublicId !== uploaded.publicId
  ) {
    await deleteStoredImage(previousResumePublicId, previousResumeUrl);
  }

  return user;
};

const deleteResume = async (userId) => {
  const existingUser = await authRepo.findById(userId);
  if (!existingUser) {
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  const previousResumePublicId = existingUser.resumePublicId || "";
  const previousResumeUrl = existingUser.resumeUrl || "";

  const user = await authRepo.updateUserProfile(userId, {
    resumeUrl: "",
    resumePublicId: "",
    resumeFilename: "",
  });

  await deleteStoredImage(previousResumePublicId, previousResumeUrl);
  return user;
};

const updateUserResumeByAdmin = async (targetUserId, file, actorUser = null) => {
  let targetUser;
  try {
    targetUser = await ensureCanEditUser(targetUserId, actorUser);
  } catch (err) {
    if (file) await cleanupUploadedFiles([file]);
    throw err;
  }
  return updateResume(targetUser._id, file);
};

const deleteUserResumeByAdmin = async (targetUserId, actorUser = null) => {
  const targetUser = await ensureCanEditUser(targetUserId, actorUser);
  return deleteResume(targetUser._id);
};

const uploadProjectImages = async (userId, files = []) => {
  if (!Array.isArray(files) || files.length === 0) {
    throw createServiceError(
      "Please select at least one project image to upload.",
      400,
      "FILE_REQUIRED",
      { images: "At least one image file is required." }
    );
  }

  const existingUser = await authRepo.findById(userId);
  if (!existingUser) {
    await cleanupUploadedFiles(files);
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  return Promise.all(
    files.map((file) => saveUploadedFile(file, "projects", existingUser._id))
  );
};

const uploadUserProjectImagesByAdmin = async (
  targetUserId,
  files = [],
  actorUser = null
) => {
  let targetUser;
  try {
    targetUser = await ensureCanEditUser(targetUserId, actorUser);
  } catch (err) {
    if (Array.isArray(files) && files.length > 0) {
      await cleanupUploadedFiles(files);
    }
    throw err;
  }
  return uploadProjectImages(targetUser._id, files);
};

const submitContactMessage = async (targetUserId, { name, email, message } = {}) => {
  const recipient = await getUserById(targetUserId);
  if (!recipient.isActive) {
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  const fields = {};
  const cleanName = sanitizeText(name, { maxLength: 100 });
  if (!cleanName) fields.name = "Your name is required.";

  let normalizedEmail = "";
  if (typeof email !== "string" || !email.trim()) {
    fields.email = "Your email is required.";
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    fields.email = "Please enter a valid email address.";
  } else {
    normalizedEmail = email.trim().toLowerCase();
  }

  const cleanMessage = sanitizeText(message, { maxLength: 2000 });
  if (!cleanMessage) fields.message = "Message cannot be empty.";

  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please fill out all contact form fields.");
  }

  return authRepo.createContactMessage({
    recipient: recipient._id,
    recipientUserId: recipient.userId || String(recipient._id),
    name: cleanName,
    email: normalizedEmail,
    message: cleanMessage,
  });
};

const getOwnMessages = async (userId) => {
  return authRepo.findContactMessagesByRecipient(userId);
};

const markMessageRead = async (userId, messageId) => {
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    throw createServiceError("Invalid message ID format.", 400, "INVALID_MESSAGE_ID");
  }
  const msg = await authRepo.markContactMessageRead(userId, messageId);
  if (!msg) throw createServiceError("Message not found.", 404, "MESSAGE_NOT_FOUND");
  return msg;
};

const deleteOwnMessage = async (userId, messageId) => {
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    throw createServiceError("Invalid message ID format.", 400, "INVALID_MESSAGE_ID");
  }
  const msg = await authRepo.deleteContactMessage(userId, messageId);
  if (!msg) throw createServiceError("Message not found.", 404, "MESSAGE_NOT_FOUND");
  return msg;
};

const addVideo = async (userId, file, captionInput = "") => {
  if (!file) {
    throw createServiceError(
      "Please select a video file to upload.",
      400,
      "FILE_REQUIRED",
      { video: "Video file is required." }
    );
  }

  const existingUser = await authRepo.findById(userId);
  if (!existingUser) {
    await cleanupUploadedFiles([file]);
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  const existingVideos = (existingUser.images || []).filter(
    (item) => item.mediaType === "video"
  );

  const uploaded = await saveUploadedFile(file, "videos", existingUser._id);
  const videoDoc = {
    url: uploaded.url,
    publicId: uploaded.publicId,
    mediaType: "video",
    caption: sanitizeText(String(captionInput || ""), { maxLength: 200 }),
  };

  let updatedUser;
  try {
    updatedUser = await authRepo.addUserImages(userId, [videoDoc]);
  } catch (err) {
    await deleteStoredImage(uploaded.publicId, uploaded.url);
    throw err;
  }

  for (const oldVideo of existingVideos) {
    updatedUser = await authRepo.removeUserImage(userId, oldVideo._id);
    await deleteStoredImage(oldVideo.publicId, oldVideo.url);
  }

  return {
    user: updatedUser,
    images: formatImages(updatedUser.images),
  };
};

const addUserVideoByAdmin = async (
  targetUserId,
  file,
  captionInput = "",
  actorUser = null
) => {
  let targetUser;
  try {
    targetUser = await ensureCanEditUser(targetUserId, actorUser);
  } catch (err) {
    if (file) await cleanupUploadedFiles([file]);
    throw err;
  }
  return addVideo(targetUser._id, file, captionInput);
};

const pickAllowedSocialKeys = (source, allowedKeys) => {
  if (!source || typeof source !== "object") return undefined;
  const parsed =
    typeof source === "string"
      ? (() => {
          try {
            return JSON.parse(source);
          } catch {
            return {};
          }
        })()
      : source;
  const subset = {};
  for (const key of allowedKeys) {
    if (parsed[key] !== undefined) subset[key] = parsed[key];
  }
  return Object.keys(subset).length > 0 ? subset : undefined;
};

const PEOPLE_SOCIAL_KEYS = [
  "facebook",
  "instagram",
  "whatsapp",
  "twitter",
  "youtube",
];

const DEVELOPER_SOCIAL_KEYS = [
  "github",
  "linkedin",
  "naukri",
  "behance",
  "dribbble",
  "website",
  "calendly",
];

const parseSectionObject = (val) => {
  if (val && typeof val === "object" && !Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      return {};
    }
  }
  return {};
};

const buildPeopleUpdatePayload = (data = {}) => {
  const contact = parseSectionObject(data.contact);
  const payload = {};
  if (data.name !== undefined) payload.name = data.name;
  if (data.lastName !== undefined) payload.lastName = data.lastName;
  if (data.peopleTitle !== undefined || data.title !== undefined) {
    payload.peopleTitle = data.peopleTitle ?? data.title;
  }
  if (data.peopleRole !== undefined || data.role !== undefined) {
    payload.peopleRole = data.peopleRole ?? data.role;
  }
  const resolvedMobile =
    data.peopleMobileNumber ??
    data.personalMobileNumber ??
    data.peoplePhone ??
    data.personalPhone ??
    data.mobileNumber ??
    contact.mobileNumber;
  if (resolvedMobile !== undefined) {
    payload.peopleMobileNumber = resolvedMobile;
  }
  const resolvedEmail =
    data.peopleEmail ??
    data.personalEmail ??
    data.email ??
    contact.email;
  if (resolvedEmail !== undefined) {
    payload.peopleEmail = resolvedEmail;
  }
  if (data.whatIDoInLife !== undefined || data.whatIDo !== undefined) {
    payload.whatIDoInLife = data.whatIDoInLife ?? data.whatIDo;
  }
  if (data.personalBio !== undefined || data.about !== undefined) {
    payload.personalBio = data.personalBio ?? data.about;
  }
  if (
    data.personalLocation !== undefined ||
    data.location !== undefined ||
    contact.location !== undefined
  ) {
    payload.personalLocation =
      data.personalLocation ?? data.location ?? contact.location;
  }
  if (data.defaultView !== undefined) payload.defaultView = data.defaultView;

  const rawSocial = data.socialAccounts ?? data.socialLinks;
  const filteredSocial = pickAllowedSocialKeys(rawSocial, PEOPLE_SOCIAL_KEYS);
  if (filteredSocial) payload.socialLinks = filteredSocial;

  return payload;
};

const buildDeveloperUpdatePayload = (data = {}, options = {}) => {
  const home = parseSectionObject(data.home);
  const about = parseSectionObject(data.about);
  const career = parseSectionObject(data.career);
  const qualification = parseSectionObject(data.qualification);
  const contact = parseSectionObject(data.contact);

  const payload = {};

  // Home tab fields
  if (data.name !== undefined || home.name !== undefined) {
    payload.name = data.name ?? home.name;
  }
  if (data.lastName !== undefined || home.lastName !== undefined) {
    payload.lastName = data.lastName ?? home.lastName;
  }
  const resolvedDevTitle =
    data.developerTitle ??
    data.title ??
    data.currentPosition ??
    home.developerTitle ??
    home.title ??
    home.currentPosition;
  if (resolvedDevTitle !== undefined) {
    payload.developerTitle = resolvedDevTitle;
    payload.currentPosition = resolvedDevTitle;
  }
  const resolvedDevRole = data.developerRole ?? data.role ?? home.role;
  if (resolvedDevRole !== undefined) {
    payload.developerRole = resolvedDevRole;
  }
  if (data.valueStatement !== undefined || home.valueStatement !== undefined) {
    payload.valueStatement = data.valueStatement ?? home.valueStatement;
  }
  if (data.defaultView !== undefined) payload.defaultView = data.defaultView;

  // About tab fields
  if (data.bio !== undefined || about.bio !== undefined) {
    payload.bio = data.bio ?? about.bio;
  }
  if (data.whatImGoodAt !== undefined || about.whatImGoodAt !== undefined) {
    payload.whatImGoodAt = data.whatImGoodAt ?? about.whatImGoodAt;
  }
  if (data.nowLine !== undefined || about.nowLine !== undefined) {
    payload.nowLine = data.nowLine ?? about.nowLine;
  }
  if (
    data.location !== undefined ||
    about.location !== undefined ||
    home.location !== undefined
  ) {
    payload.location = data.location ?? about.location ?? home.location;
  }
  if (
    data.availability !== undefined ||
    about.availability !== undefined ||
    home.availability !== undefined
  ) {
    payload.availability =
      data.availability ?? about.availability ?? home.availability;
  }
  if (data.testimonials !== undefined || about.testimonials !== undefined) {
    payload.testimonials = data.testimonials ?? about.testimonials;
  }
  if (data.howIWork !== undefined || about.howIWork !== undefined) {
    payload.howIWork = data.howIWork ?? about.howIWork;
  }
  if (data.articles !== undefined || about.articles !== undefined) {
    payload.articles = data.articles ?? about.articles;
  }
  if (data.experiments !== undefined || about.experiments !== undefined) {
    payload.experiments = data.experiments ?? about.experiments;
  }

  // Career tab fields
  if (
    data.currentRoleExperienceYears !== undefined ||
    career.currentRoleExperienceYears !== undefined ||
    home.currentRoleExperienceYears !== undefined
  ) {
    payload.currentRoleExperienceYears =
      data.currentRoleExperienceYears ??
      career.currentRoleExperienceYears ??
      home.currentRoleExperienceYears;
  }
  if (
    data.totalExperienceYears !== undefined ||
    career.totalExperienceYears !== undefined ||
    home.totalExperienceYears !== undefined
  ) {
    payload.totalExperienceYears =
      data.totalExperienceYears ??
      career.totalExperienceYears ??
      home.totalExperienceYears;
  }
  if (data.experience !== undefined || career.experience !== undefined) {
    payload.experience = data.experience ?? career.experience;
  }

  // Qualification tab fields
  if (data.education !== undefined || qualification.education !== undefined) {
    payload.education = data.education ?? qualification.education;
  }

  // Skills & Projects tabs
  if (data.skills !== undefined) payload.skills = data.skills;
  if (data.projects !== undefined) payload.projects = data.projects;

  // Contact tab fields
  const resolvedDevMobile =
    data.developerMobileNumber ??
    data.developerPhone ??
    data.mobileNumber ??
    contact.mobileNumber ??
    home.mobileNumber;
  if (resolvedDevMobile !== undefined) {
    payload.developerMobileNumber = resolvedDevMobile;
    payload.mobileNumber = resolvedDevMobile;
  }
  const resolvedDevEmail =
    data.developerEmail ??
    contact.email ??
    home.email ??
    (!options.allowEmail ? data.email : undefined);
  if (resolvedDevEmail !== undefined) {
    payload.developerEmail = resolvedDevEmail;
  }
  if (data.permanentAddress !== undefined) {
    payload.permanentAddress = data.permanentAddress;
  }
  const rawSocial = data.socialLinks ?? (Object.keys(contact).length ? contact : undefined);
  const filteredSocial = pickAllowedSocialKeys(rawSocial, DEVELOPER_SOCIAL_KEYS);
  if (filteredSocial) payload.socialLinks = filteredSocial;

  // SEO & Theme (white / light-blue UI customization)
  if (data.seo !== undefined) payload.seo = data.seo;
  if (data.developerTheme !== undefined || data.theme !== undefined) {
    payload.developerTheme = data.developerTheme ?? data.theme;
  }

  return payload;
};

const updatePeopleProfile = async (userId, data = {}, file = null) => {
  const payload = buildPeopleUpdatePayload(data);
  if (Object.keys(payload).length === 0 && !file) {
    throw createServiceError(
      "Please provide at least one People View field or file to update.",
      400,
      "NO_DATA_PROVIDED"
    );
  }
  return updateOwnProfile(userId, payload, file);
};

const updateDeveloperProfile = async (
  userId,
  data = {},
  file = null,
  options = {}
) => {
  const payload = buildDeveloperUpdatePayload(data, options);
  if (options.allowEmail && data.email !== undefined) {
    payload.email = data.email;
  }
  if (Object.keys(payload).length === 0 && !file) {
    throw createServiceError(
      "Please provide at least one Developer View field or file to update.",
      400,
      "NO_DATA_PROVIDED"
    );
  }
  return updateOwnProfile(userId, payload, file, options);
};

const updateUserPeopleProfileByAdmin = async (
  targetUserId,
  data = {},
  file = null,
  actorUser = null
) => {
  let targetUser;
  try {
    targetUser = await ensureCanEditUser(targetUserId, actorUser);
  } catch (err) {
    if (file) await cleanupUploadedFiles([file]);
    throw err;
  }
  return updatePeopleProfile(targetUser._id, data, file);
};

const updateUserDeveloperProfileByAdmin = async (
  targetUserId,
  data = {},
  file = null,
  actorUser = null
) => {
  let targetUser;
  try {
    targetUser = await ensureCanEditUser(targetUserId, actorUser);
  } catch (err) {
    if (file) await cleanupUploadedFiles([file]);
    throw err;
  }
  return updateDeveloperProfile(targetUser._id, data, file, {
    allowEmail: true,
  });
};

const changeOwnPassword = async (
  userId,
  { currentPassword, newPassword } = {}
) => {
  const fields = {};
  if (typeof currentPassword !== "string" || !currentPassword) {
    fields.currentPassword = "Current password is required.";
  }
  if (typeof newPassword !== "string" || !newPassword) {
    fields.newPassword = "New password is required.";
  } else if (newPassword.length < 6) {
    fields.newPassword = "New password must be at least 6 characters.";
  }

  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please fix the highlighted password fields.");
  }

  const user = await authRepo.findByIdWithPassword(userId);
  if (!user) {
    throw createServiceError("User not found.", 404, "USER_NOT_FOUND");
  }

  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) {
    throw createServiceError(
      "Current password is incorrect.",
      401,
      "INVALID_CREDENTIALS",
      { currentPassword: "Current password is incorrect." }
    );
  }

  const hashed = await bcrypt.hash(newPassword, 10);
  return authRepo.updateUserPassword(user._id, hashed);
};

const resetUserPasswordByAdmin = async (
  targetUserId,
  { newPassword, password } = {},
  actorUser = null
) => {
  const targetUser = await ensureCanEditUser(targetUserId, actorUser);

  const rawPassword = newPassword !== undefined ? newPassword : password;
  const fields = {};
  if (typeof rawPassword !== "string" || !rawPassword) {
    fields.newPassword = "New password is required.";
  } else if (rawPassword.length < 6) {
    fields.newPassword = "New password must be at least 6 characters.";
  }

  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please enter a valid new password.");
  }

  const hashed = await bcrypt.hash(rawPassword, 10);
  return authRepo.updateUserPassword(targetUser._id, hashed);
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
  changeOwnPassword,
  resetUserPasswordByAdmin,
  updateOwnProfile,
  updatePeopleProfile,
  updateDeveloperProfile,
  updateProfilePicture,
  deleteProfilePicture,
  getOwnImages,
  addImages,
  addVideo,
  updateImageCaption,
  deleteImage,
  updateResume,
  deleteResume,
  uploadProjectImages,
  submitContactMessage,
  getOwnMessages,
  markMessageRead,
  deleteOwnMessage,
  updateUserProfileByAdmin,
  updateUserPeopleProfileByAdmin,
  updateUserDeveloperProfileByAdmin,
  updateUserPictureByAdmin,
  deleteUserPictureByAdmin,
  addUserImagesByAdmin,
  addUserVideoByAdmin,
  updateUserImageCaptionByAdmin,
  deleteUserImageByAdmin,
  updateUserResumeByAdmin,
  deleteUserResumeByAdmin,
  uploadUserProjectImagesByAdmin,
  formatImages,
};