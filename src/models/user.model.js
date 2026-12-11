const mongoose = require("mongoose");

const projectImageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: "" },
    caption: { type: String, default: "", maxlength: 200 },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
    },
    // Hero & Basic fields
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },
    password: {
      type: String,
      required: true,
    },
    bio: { type: String, maxlength: 1500, default: "" },
    personalBio: { type: String, maxlength: 1500, default: "" },
    whatIDoInLife: { type: String, maxlength: 200, default: "" },
    personalLocation: { type: String, maxlength: 150, default: "" },
    peopleTitle: { type: String, maxlength: 150, default: "" },
    peopleRole: { type: String, maxlength: 150, default: "" },
    peopleMobileNumber: { type: String, maxlength: 30, default: "" },
    peopleEmail: { type: String, maxlength: 150, default: "" },
    developerTitle: { type: String, maxlength: 150, default: "" },
    developerRole: { type: String, maxlength: 150, default: "" },
    developerMobileNumber: { type: String, maxlength: 30, default: "" },
    developerEmail: { type: String, maxlength: 150, default: "" },
    defaultView: {
      type: String,
      enum: ["people", "developer"],
      default: "people",
    },
    currentRoleExperienceYears: { type: Number, min: 0, default: null },
    totalExperienceYears: { type: Number, min: 0, default: null },
    valueStatement: { type: String, maxlength: 300, default: "" },
    location: { type: String, maxlength: 150, default: "" },
    availability: { type: String, maxlength: 120, default: "" },
    whatImGoodAt: { type: String, maxlength: 300, default: "" },
    nowLine: { type: String, maxlength: 300, default: "" },
    role: {
      type: String,
      enum: ["SUPER_ADMIN", "ADMIN", "USER"],
      default: "USER",
    },
    isActive: {
      type: Boolean,
      default: true,
    },

    // Profile & Contact fields
    lastName: {
      type: String,
      default: "",
    },
    mobileNumber: {
      type: String,
      default: "",
    },
    permanentAddress: {
      type: String,
      default: "",
    },
    currentPosition: {
      type: String,
      default: "",
    },
    profileImage: {
      type: String,
      default: "",
    },
    profileImagePublicId: {
      type: String,
      default: "",
    },
    resumeUrl: {
      type: String,
      default: "",
    },
    resumePublicId: {
      type: String,
      default: "",
    },
    resumeFilename: {
      type: String,
      default: "",
    },
    socialLinks: {
      linkedin: { type: String, default: "" },
      github: { type: String, default: "" },
      naukri: { type: String, default: "" },
      behance: { type: String, default: "" },
      dribbble: { type: String, default: "" },
      website: { type: String, default: "" },
      whatsapp: { type: String, default: "" },
      calendly: { type: String, default: "" },
      facebook: { type: String, default: "" },
      instagram: { type: String, default: "" },
      twitter: { type: String, default: "" },
      youtube: { type: String, default: "" },
    },
    skills: {
      development: { type: [String], default: [] },
      design: { type: [String], default: [] },
      tools: { type: [String], default: [] },
    },
    images: [
      {
        url: {
          type: String,
          required: true,
        },
        publicId: {
          type: String,
          default: "",
        },
        mediaType: {
          type: String,
          enum: ["image", "video"],
          default: "image",
        },
        caption: {
          type: String,
          default: "",
          maxlength: 200,
        },
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    projects: [
      {
        title: { type: String, required: true, maxlength: 150 },
        summary: { type: String, default: "", maxlength: 300 },
        coverImage: { type: String, default: "" },
        coverImagePublicId: { type: String, default: "" },
        screenshots: { type: [projectImageSchema], default: [] },
        demoVideoUrl: { type: String, default: "" },
        problem: { type: String, default: "", maxlength: 1500 },
        role: { type: String, default: "", maxlength: 120 },
        techStack: { type: [String], default: [] },
        challenge: { type: String, default: "", maxlength: 1500 },
        outcome: { type: String, default: "", maxlength: 500 },
        liveUrl: { type: String, default: "" },
        githubUrl: { type: String, default: "" },
        designUrl: { type: String, default: "" },
        wireframesUrl: { type: String, default: "" },
        userFlow: { type: String, default: "", maxlength: 1500 },
        finalUiImages: { type: [projectImageSchema], default: [] },
        isFeatured: { type: Boolean, default: true },
        order: { type: Number, default: 0 },
      },
    ],

    // Experience array
    experience: [
      {
        company: {
          type: String,
          required: true,
        },
        position: {
          type: String,
          required: true,
        },
        type: {
          type: String,
          default: "",
        },
        location: {
          type: String,
          default: "",
        },
        startDate: {
          type: Date,
        },
        endDate: {
          type: Date,
        },
        impact: {
          type: String,
          default: "",
        },
        description: {
          type: String,
        },
        tags: {
          type: [String],
          default: [],
        },
        isCurrent: {
          type: Boolean,
          default: false,
        },
      },
    ],

    // Education & Certifications array
    education: [
      {
        institution: {
          type: String,
          required: true,
        },
        degree: {
          type: String,
          required: true,
        },
        entryType: {
          type: String,
          default: "degree",
        },
        fieldOfStudy: {
          type: String,
        },
        credentialUrl: {
          type: String,
          default: "",
        },
        startDate: {
          type: Date,
        },
        endDate: {
          type: Date,
        },
        description: {
          type: String,
        },
      },
    ],

    // Nice-to-have sections
    testimonials: [
      {
        name: { type: String, required: true, maxlength: 100 },
        role: { type: String, default: "", maxlength: 120 },
        company: { type: String, default: "", maxlength: 120 },
        quote: { type: String, required: true, maxlength: 500 },
      },
    ],
    howIWork: [
      {
        stepNumber: { type: Number, default: 1 },
        title: { type: String, required: true, maxlength: 100 },
        description: { type: String, default: "", maxlength: 400 },
      },
    ],
    articles: [
      {
        title: { type: String, required: true, maxlength: 200 },
        summary: { type: String, default: "", maxlength: 400 },
        url: { type: String, default: "" },
        content: { type: String, default: "", maxlength: 5000 },
        tags: { type: [String], default: [] },
        publishedAt: { type: Date, default: Date.now },
      },
    ],
    experiments: [
      {
        title: { type: String, required: true, maxlength: 150 },
        description: { type: String, default: "", maxlength: 400 },
        url: { type: String, default: "" },
        techStack: { type: [String], default: [] },
      },
    ],

    // Site-level / SEO metadata for public card page
    seo: {
      metaTitle: { type: String, default: "", maxlength: 120 },
      metaDescription: { type: String, default: "", maxlength: 300 },
      socialShareImage: { type: String, default: "" },
    },

    // Developer View theme settings (white & light blue default)
    developerTheme: {
      background: { type: String, default: "#ffffff" },
      surfaceGradient: {
        type: String,
        default: "linear-gradient(135deg, #ffffff 0%, #e0f2fe 55%, #ecfdf5 100%)",
      },
      primaryAccent: { type: String, default: "#0284c7" },
      pillActiveBg: { type: String, default: "#e0f2fe" },
      pillActiveText: { type: String, default: "#0284c7" },
      bodyFont: { type: String, default: "'Google Sans', sans-serif" },
      headingTransform: { type: String, default: "uppercase" },
      headingWeight: { type: String, default: "bold" },
      headingAlign: { type: String, default: "left" },
    },

    // Track who created this user (for SUPER_ADMIN tracking)
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
