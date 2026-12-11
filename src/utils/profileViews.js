const formatMediaItems = (images = []) =>
  images.map((img) => ({
    _id: img._id,
    url: img.url,
    mediaType: img.mediaType || "image",
    caption: img.caption || "",
    uploadedAt: img.uploadedAt,
  }));

const toTimestamp = (value) => {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isNaN(ts) ? 0 : ts;
};

const sortExperience = (experience = []) =>
  [...experience].sort((a, b) => {
    if (Boolean(a.isCurrent) !== Boolean(b.isCurrent)) {
      return a.isCurrent ? -1 : 1;
    }
    const diffStart = toTimestamp(b.startDate) - toTimestamp(a.startDate);
    if (diffStart !== 0) return diffStart;
    return toTimestamp(b.endDate) - toTimestamp(a.endDate);
  });

const sortEducation = (education = []) =>
  [...education].sort((a, b) => {
    const diffEnd = toTimestamp(b.endDate) - toTimestamp(a.endDate);
    if (diffEnd !== 0) return diffEnd;
    return toTimestamp(b.startDate) - toTimestamp(a.startDate);
  });

const sortProjects = (projects = []) =>
  [...projects].sort((a, b) => {
    const aFeatured = a.isFeatured !== false ? 1 : 0;
    const bFeatured = b.isFeatured !== false ? 1 : 0;
    if (aFeatured !== bFeatured) return bFeatured - aFeatured;
    return (a.order ?? 0) - (b.order ?? 0);
  });

const roundOneDecimal = (num) => Math.max(0, Math.round(num * 10) / 10);

const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const formatMonthYear = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return MONTH_YEAR_FORMATTER.format(date);
};

const formatDateRange = (startDate, endDate, isCurrent) => {
  const startLabel = formatMonthYear(startDate);
  if (!startLabel) return "";
  const endLabel = isCurrent || !endDate ? "Present" : formatMonthYear(endDate);
  return `${startLabel} – ${endLabel}`;
};

const formatCareerTimeline = (experience = []) =>
  experience.map((item) => {
    const plain = item.toObject ? item.toObject() : item;
    const end = plain.isCurrent || !plain.endDate ? new Date() : plain.endDate;
    return {
      ...plain,
      title: `${plain.position} — ${plain.company}`,
      subtitle: [plain.location, plain.type].filter(Boolean).join(" · "),
      dateRange: formatDateRange(plain.startDate, plain.endDate, plain.isCurrent),
      durationYears: plain.startDate ? computeYearsBetween(plain.startDate, end) : 0,
      tags: Array.isArray(plain.tags) ? plain.tags : [],
    };
  });

const computeYearsBetween = (startDate, endDate = new Date()) => {
  const start = toTimestamp(startDate);
  if (!start) return 0;
  const end = endDate ? toTimestamp(endDate) : Date.now();
  if (!end || end <= start) return 0;
  const msPerYear = 1000 * 60 * 60 * 24 * 365.25;
  return roundOneDecimal((end - start) / msPerYear);
};

const computeRoleExperienceYears = (user, sortedExperience) => {
  const explicitCurrent =
    typeof user.currentRoleExperienceYears === "number"
      ? user.currentRoleExperienceYears
      : null;
  const explicitTotal =
    typeof user.totalExperienceYears === "number"
      ? user.totalExperienceYears
      : null;

  const currentRoleItem = sortedExperience.find(
    (item) => item.isCurrent && item.startDate
  );
  const computedCurrent = currentRoleItem
    ? computeYearsBetween(currentRoleItem.startDate)
    : 0;

  const computedTotal = roundOneDecimal(
    sortedExperience.reduce((sum, item) => {
      if (!item.startDate) return sum;
      const end = item.isCurrent || !item.endDate ? new Date() : item.endDate;
      return sum + computeYearsBetween(item.startDate, end);
    }, 0)
  );

  return {
    currentRoleExperienceYears:
      explicitCurrent !== null ? explicitCurrent : computedCurrent,
    totalExperienceYears:
      explicitTotal !== null ? explicitTotal : computedTotal,
  };
};

/**
 * Caps People View gallery to at most 4 items total, with at most 1 video.
 */
const buildPeopleGallery = (mediaItems = []) => {
  const photos = mediaItems.filter((item) => item.mediaType !== "video");
  const videos = mediaItems.filter((item) => item.mediaType === "video");

  const selectedVideo = videos.length > 0 ? [videos[0]] : [];
  const maxPhotos = 4 - selectedVideo.length;
  const selectedPhotos = photos.slice(0, maxPhotos);
  const items = [...selectedPhotos, ...selectedVideo];

  return {
    items,
    photoCount: selectedPhotos.length,
    videoCount: selectedVideo.length,
    maxItems: 4,
    maxVideos: 1,
  };
};

const buildPeopleView = (user) => {
  const links = user.socialLinks || {};
  const gallery = buildPeopleGallery(formatMediaItems(user.images));
  const contact = {
    email: user.peopleEmail || "",
    mobileNumber: user.peopleMobileNumber || "",
    location: user.personalLocation || "",
  };

  return {
    view: "people",
    userId: user.userId || user._id,
    name: user.name,
    fullName: user.name,
    lastName: user.lastName || "",
    profileImage: user.profileImage || "",
    title: user.peopleTitle || "",
    role: user.peopleRole || "",
    email: contact.email,
    mobileNumber: contact.mobileNumber,
    contact,
    whatIDo: user.whatIDoInLife || "",
    about: user.personalBio || "",
    location: user.personalLocation || "",
    gallery: gallery.items,
    galleryMeta: {
      photoCount: gallery.photoCount,
      videoCount: gallery.videoCount,
      totalCount: gallery.items.length,
      maxItems: gallery.maxItems,
      maxVideos: gallery.maxVideos,
    },
    socialAccounts: {
      facebook: links.facebook || "",
      instagram: links.instagram || "",
      whatsapp: links.whatsapp || "",
      twitter: links.twitter || "",
      youtube: links.youtube || "",
    },
  };
};

const DEFAULT_DEVELOPER_THEME = {
  background: "#ffffff",
  surfaceGradient: "linear-gradient(135deg, #ffffff 0%, #e0f2fe 55%, #ecfdf5 100%)",
  primaryAccent: "#0284c7",
  pillActiveBg: "#e0f2fe",
  pillActiveText: "#0284c7",
  bodyFont: "'Google Sans', sans-serif",
  headingTransform: "uppercase",
  headingWeight: "bold",
  headingAlign: "left",
};

const buildDeveloperView = (user) => {
  const links = user.socialLinks || {};
  const sortedExperience = sortExperience(user.experience || []);
  const currentRole = sortedExperience.filter((item) => item.isCurrent);
  const previousCompanies = sortedExperience.filter((item) => !item.isCurrent);
  const { currentRoleExperienceYears, totalExperienceYears } =
    computeRoleExperienceYears(user, sortedExperience);

  const sortedHowIWork = [...(user.howIWork || [])].sort(
    (a, b) => (a.stepNumber ?? 0) - (b.stepNumber ?? 0)
  );
  const sortedArticles = [...(user.articles || [])].sort(
    (a, b) => toTimestamp(b.publishedAt) - toTimestamp(a.publishedAt)
  );
  const sortedEducation = sortEducation(user.education || []);
  const sortedProjects = sortProjects(user.projects || []);
  const skills = user.skills || { development: [], design: [], tools: [] };
  const resume = {
    url: user.resumeUrl || "",
    filename: user.resumeFilename || "",
    downloadUrl: user.resumeUrl ? `${user.resumeUrl}?download=1` : "",
  };
  const devTitle = user.developerTitle || user.currentPosition || "";
  const devRole = user.developerRole || "";
  const devMobile = user.developerMobileNumber || user.mobileNumber || "";
  const devEmail = user.developerEmail || user.email || "";

  const contact = {
    email: devEmail,
    mobileNumber: devMobile,
    location: user.location || user.permanentAddress || "",
    github: links.github || "",
    linkedin: links.linkedin || "",
    naukri: links.naukri || "",
    behance: links.behance || "",
    dribbble: links.dribbble || "",
    website: links.website || "",
    calendly: links.calendly || "",
  };
  const theme = {
    ...DEFAULT_DEVELOPER_THEME,
    ...(user.developerTheme && typeof user.developerTheme === "object"
      ? Object.fromEntries(
          Object.entries(user.developerTheme.toObject ? user.developerTheme.toObject() : user.developerTheme)
            .filter(([, v]) => Boolean(v))
        )
      : {}),
  };

  return {
    view: "developer",
    userId: user.userId || user._id,
    name: user.name,
    fullName: user.name,
    lastName: user.lastName || "",
    profileImage: user.profileImage || "",
    title: devTitle,
    role: devRole,
    currentPosition: devTitle,
    email: devEmail,
    mobileNumber: devMobile,
    valueStatement: user.valueStatement || "",
    bio: user.bio || "",
    whatImGoodAt: user.whatImGoodAt || "",
    nowLine: user.nowLine || "",
    location: user.location || user.permanentAddress || "",
    availability: user.availability || "",
    currentRoleExperienceYears,
    totalExperienceYears,
    currentRole,
    previousCompanies,
    experience: sortedExperience,
    projects: sortedProjects,
    skills,
    resume,
    education: sortedEducation,
    contact,
    testimonials: user.testimonials || [],
    howIWork: sortedHowIWork,
    articles: sortedArticles,
    experiments: user.experiments || [],
    seo: user.seo || { metaTitle: "", metaDescription: "", socialShareImage: "" },
    theme,
    sections: {
      home: {
        name: user.name,
        fullName: user.name,
        lastName: user.lastName || "",
        profileImage: user.profileImage || "",
        title: devTitle,
        role: devRole,
        currentPosition: devTitle,
        email: devEmail,
        mobileNumber: devMobile,
        valueStatement: user.valueStatement || "",
        currentRoleExperienceYears,
        totalExperienceYears,
        availability: user.availability || "",
        location: user.location || user.permanentAddress || "",
        resume,
      },
      about: {
        bio: user.bio || "",
        whatImGoodAt: user.whatImGoodAt || "",
        nowLine: user.nowLine || "",
        location: user.location || user.permanentAddress || "",
        availability: user.availability || "",
        testimonials: user.testimonials || [],
        howIWork: sortedHowIWork,
        articles: sortedArticles,
        experiments: user.experiments || [],
      },
      career: {
        heading: "Career",
        subheading: "WHERE I WORK",
        currentRoleExperienceYears,
        totalExperienceYears,
        timeline: formatCareerTimeline(sortedExperience),
        currentRole: formatCareerTimeline(currentRole),
        previousCompanies: formatCareerTimeline(previousCompanies),
        experience: formatCareerTimeline(sortedExperience),
      },
      qualification: {
        education: sortedEducation,
      },
      skills,
      projects: sortedProjects,
      contact,
    },
  };
};

module.exports = {
  formatMediaItems,
  sortExperience,
  sortEducation,
  sortProjects,
  computeRoleExperienceYears,
  buildPeopleGallery,
  buildPeopleView,
  buildDeveloperView,
};
