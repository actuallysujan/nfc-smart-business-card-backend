const { sanitizeText } = require("../middlewares/sanitize.middleware");
const { AppError } = require("./apiResponse");

const throwValidationErrors = (fields, message = "Validation failed.") => {
  throw new AppError(message, {
    statusCode: 422,
    code: "VALIDATION_ERROR",
    fields,
  });
};

const parseJsonOrValue = (value, fieldKey, label, expectType = "array") => {
  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      throwValidationErrors(
        { [fieldKey]: `${label} must be valid JSON.` },
        `Invalid ${label.toLowerCase()} format.`
      );
    }
  }
  const isValid =
    expectType === "array"
      ? Array.isArray(parsed)
      : parsed && typeof parsed === "object" && !Array.isArray(parsed);

  if (!isValid) {
    throwValidationErrors(
      { [fieldKey]: `${label} must be ${expectType === "array" ? "an array" : "an object"}.` },
      `Invalid ${label.toLowerCase()} format.`
    );
  }
  return parsed;
};

const sanitizeStringArray = (arr, fieldKey, maxItems = 30, maxLen = 60) => {
  if (!Array.isArray(arr)) {
    throwValidationErrors({ [fieldKey]: "Must be an array of strings." });
  }
  return arr
    .slice(0, maxItems)
    .map((item) => sanitizeText(String(item || ""), { maxLength: maxLen }))
    .filter(Boolean);
};

const sanitizeUrlString = (value, maxLength = 500) => {
  if (typeof value !== "string") return "";
  const cleaned = value.replace(/\0/g, "").trim().slice(0, maxLength);
  if (!cleaned) return "";
  if (
    /^(https?:\/\/|\/api\/v1\/media\/|\/uploads\/|mailto:|tel:)/i.test(cleaned)
  ) {
    return cleaned;
  }
  // Block javascript: or data: URLs
  if (/^[a-z]+:/i.test(cleaned)) {
    return "";
  }
  return cleaned;
};

const sanitizeProjectImages = (list) => {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && (typeof item === "string" || typeof item.url === "string"))
    .slice(0, 10)
    .map((item) => {
      if (typeof item === "string") {
        return { url: sanitizeUrlString(item), publicId: "", caption: "" };
      }
      return {
        url: sanitizeUrlString(item.url),
        publicId: sanitizeText(item.publicId || "", { maxLength: 200 }),
        caption: sanitizeText(item.caption || "", { maxLength: 200 }),
      };
    })
    .filter((item) => Boolean(item.url));
};

const sanitizeSocialLinks = (input) => {
  const obj = parseJsonOrValue(input, "socialLinks", "Social links", "object");
  const keys = [
    "linkedin",
    "github",
    "naukri",
    "behance",
    "dribbble",
    "website",
    "whatsapp",
    "calendly",
    "facebook",
    "instagram",
    "twitter",
    "youtube",
  ];
  const clean = {};
  for (const key of keys) {
    if (obj[key] !== undefined) {
      clean[key] = sanitizeUrlString(String(obj[key] || ""));
    }
  }
  return clean;
};

const sanitizeSkills = (input) => {
  const obj = parseJsonOrValue(input, "skills", "Skills", "object");
  const clean = {};
  for (const group of ["development", "design", "tools"]) {
    if (obj[group] !== undefined) {
      clean[group] = sanitizeStringArray(obj[group], `skills.${group}`);
    }
  }
  return clean;
};

const sanitizeSeo = (input) => {
  const obj = parseJsonOrValue(input, "seo", "SEO metadata", "object");
  const clean = {};
  if (obj.metaTitle !== undefined) {
    clean.metaTitle = sanitizeText(obj.metaTitle, { maxLength: 120 });
  }
  if (obj.metaDescription !== undefined) {
    clean.metaDescription = sanitizeText(obj.metaDescription, { maxLength: 300 });
  }
  if (obj.socialShareImage !== undefined) {
    clean.socialShareImage = sanitizeUrlString(obj.socialShareImage);
  }
  return clean;
};

const sanitizeProjects = (input) => {
  const items = parseJsonOrValue(input, "projects", "Projects", "array");
  const fields = {};
  const sanitized = items.map((item, idx) => {
    if (!item || typeof item !== "object") {
      fields[`projects.${idx}`] = "Project entry must be an object.";
      return null;
    }
    const title = sanitizeText(item.title, { maxLength: 150 });
    if (!title) fields[`projects.${idx}.title`] = "Project title is required.";

    return {
      title,
      summary: sanitizeText(item.summary || "", { maxLength: 300 }),
      coverImage: sanitizeUrlString(item.coverImage || ""),
      coverImagePublicId: sanitizeText(item.coverImagePublicId || "", { maxLength: 200 }),
      screenshots: sanitizeProjectImages(item.screenshots),
      demoVideoUrl: sanitizeUrlString(item.demoVideoUrl || ""),
      problem: sanitizeText(item.problem || "", { maxLength: 1500 }),
      role: sanitizeText(item.role || "", { maxLength: 120 }),
      techStack: Array.isArray(item.techStack)
        ? sanitizeStringArray(item.techStack, `projects.${idx}.techStack`)
        : [],
      challenge: sanitizeText(item.challenge || "", { maxLength: 1500 }),
      outcome: sanitizeText(item.outcome || "", { maxLength: 500 }),
      liveUrl: sanitizeUrlString(item.liveUrl || ""),
      githubUrl: sanitizeUrlString(item.githubUrl || ""),
      designUrl: sanitizeUrlString(item.designUrl || ""),
      wireframesUrl: sanitizeUrlString(item.wireframesUrl || ""),
      userFlow: sanitizeText(item.userFlow || "", { maxLength: 1500 }),
      finalUiImages: sanitizeProjectImages(item.finalUiImages),
      isFeatured: item.isFeatured !== undefined ? Boolean(item.isFeatured) : true,
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : idx,
    };
  });

  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please check the project entries.");
  }
  return sanitized;
};

const sanitizeTestimonials = (input) => {
  const items = parseJsonOrValue(input, "testimonials", "Testimonials", "array");
  const fields = {};
  const sanitized = items.map((item, idx) => {
    if (!item || typeof item !== "object") {
      fields[`testimonials.${idx}`] = "Testimonial entry must be an object.";
      return null;
    }
    const name = sanitizeText(item.name, { maxLength: 100 });
    const quote = sanitizeText(item.quote, { maxLength: 500 });
    if (!name) fields[`testimonials.${idx}.name`] = "Author name is required.";
    if (!quote) fields[`testimonials.${idx}.quote`] = "Quote is required.";
    return {
      name,
      role: sanitizeText(item.role || "", { maxLength: 120 }),
      company: sanitizeText(item.company || "", { maxLength: 120 }),
      quote,
    };
  });
  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please check the testimonial entries.");
  }
  return sanitized;
};

const sanitizeHowIWork = (input) => {
  const items = parseJsonOrValue(input, "howIWork", "How I work steps", "array");
  const fields = {};
  const sanitized = items.map((item, idx) => {
    if (!item || typeof item !== "object") {
      fields[`howIWork.${idx}`] = "Step entry must be an object.";
      return null;
    }
    const title = sanitizeText(item.title, { maxLength: 100 });
    if (!title) fields[`howIWork.${idx}.title`] = "Step title is required.";
    return {
      stepNumber: Number.isFinite(Number(item.stepNumber))
        ? Number(item.stepNumber)
        : idx + 1,
      title,
      description: sanitizeText(item.description || "", { maxLength: 400 }),
    };
  });
  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please check the workflow steps.");
  }
  return sanitized;
};

const sanitizeArticles = (input) => {
  const items = parseJsonOrValue(input, "articles", "Articles", "array");
  const fields = {};
  const sanitized = items.map((item, idx) => {
    if (!item || typeof item !== "object") {
      fields[`articles.${idx}`] = "Article entry must be an object.";
      return null;
    }
    const title = sanitizeText(item.title, { maxLength: 200 });
    if (!title) fields[`articles.${idx}.title`] = "Article title is required.";
    return {
      title,
      summary: sanitizeText(item.summary || "", { maxLength: 400 }),
      url: sanitizeUrlString(item.url || ""),
      content: sanitizeText(item.content || "", { maxLength: 5000 }),
      tags: Array.isArray(item.tags)
        ? sanitizeStringArray(item.tags, `articles.${idx}.tags`)
        : [],
      ...(item.publishedAt !== undefined && { publishedAt: item.publishedAt }),
    };
  });
  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please check the article entries.");
  }
  return sanitized;
};

const sanitizeExperiments = (input) => {
  const items = parseJsonOrValue(input, "experiments", "Experiments", "array");
  const fields = {};
  const sanitized = items.map((item, idx) => {
    if (!item || typeof item !== "object") {
      fields[`experiments.${idx}`] = "Experiment entry must be an object.";
      return null;
    }
    const title = sanitizeText(item.title, { maxLength: 150 });
    if (!title) fields[`experiments.${idx}.title`] = "Experiment title is required.";
    return {
      title,
      description: sanitizeText(item.description || "", { maxLength: 400 }),
      url: sanitizeUrlString(item.url || ""),
      techStack: Array.isArray(item.techStack)
        ? sanitizeStringArray(item.techStack, `experiments.${idx}.techStack`)
        : [],
    };
  });
  if (Object.keys(fields).length > 0) {
    throwValidationErrors(fields, "Please check the experiment entries.");
  }
  return sanitized;
};

const sanitizeDeveloperTheme = (input) => {
  const obj = parseJsonOrValue(input, "developerTheme", "Developer theme", "object");
  const clean = {};
  for (const key of [
    "background",
    "surfaceGradient",
    "primaryAccent",
    "pillActiveBg",
    "pillActiveText",
    "bodyFont",
    "headingTransform",
    "headingWeight",
    "headingAlign",
  ]) {
    if (obj[key] !== undefined) {
      clean[key] = sanitizeText(String(obj[key] || ""), { maxLength: 160 });
    }
  }
  return clean;
};

module.exports = {
  throwValidationErrors,
  parseJsonOrValue,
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
};
