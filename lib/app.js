/**
 * S.N.R.S. GENXERAAI — Official Internship & Courses Portal Backend
 * Centralized Node.js REST API + Static Asset Server (Zero external dependencies)
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT_DIR = fs.existsSync(path.join(__dirname, "..", "index.html"))
  ? path.resolve(__dirname, "..")
  : process.cwd();

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const PORT = Number(process.env.PORT) || 8123;
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.VERCEL || process.env.VERCEL_ENV
  ? path.join("/tmp", "snrs-data")
  : path.join(ROOT_DIR, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");

const TOKEN_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex");
const AUTH_COOKIE_NAME = "snrs_auth_token";
const LOGIN_ATTEMPTS = new Map();
const MAX_FAILED_LOGINS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

function isAdminUser(user) {
  return Boolean(user && user.role === "ROLE_ADMIN");
}

function isStudentUser(user) {
  return Boolean(user && (user.role === "ROLE_STUDENT" || user.role === "student"));
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp"
};

const APPLICATION_STATUSES = [
  "Applied",
  "Under Review",
  "Shortlisted",
  "Selected",
  "Rejected"
];

const ENROLLMENT_STATUSES = [
  "Enrollment Submitted",
  "Under Review",
  "Approved",
  "Active",
  "Completed",
  "Cancelled"
];

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const iterations = 100000;
  const hash = crypto.pbkdf2Sync(String(password), salt, iterations, 32, "sha256").toString("hex");
  return `${salt}:${iterations}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || "").split(":");
  let salt, iterations, expected;
  if (parts.length === 3) {
    [salt, iterations, expected] = parts;
    iterations = Number(iterations) || 100000;
  } else if (parts.length === 2) {
    [salt, expected] = parts;
    iterations = 10000;
  } else {
    return false;
  }
  if (!salt || !expected) return false;
  const actual = crypto.pbkdf2Sync(String(password), salt, iterations, 32, "sha256").toString("hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function signToken(payload, ttlMs = 1000 * 60 * 60 * 24) {
  const now = Date.now();
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp: now + ttlMs })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function verifyToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac("sha256", TOKEN_SECRET).update(`${header}.${body}`).digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function uid(prefix) {
  return `${prefix}_${crypto.randomBytes(5).toString("hex")}`;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function isValidMobile(mobile) {
  const digits = String(mobile || "").replace(/[\s\-()+]/g, "");
  return /^\d{10,15}$/.test(digits);
}

function resolvePricing(pricingRule, itemOverride) {
  const baseOriginal =
    itemOverride && itemOverride.useCustomPricing && Number(itemOverride.customOriginalPrice) > 0
      ? Number(itemOverride.customOriginalPrice)
      : Number(pricingRule.originalPrice);
  const baseOffer =
    itemOverride && itemOverride.useCustomPricing && Number(itemOverride.customOfferPrice) > 0
      ? Number(itemOverride.customOfferPrice)
      : Number(pricingRule.offerPrice);

  const now = new Date();
  const validFromOk = !pricingRule.offerValidFrom || now >= new Date(pricingRule.offerValidFrom + "T00:00:00Z");
  const validUntilOk = !pricingRule.offerValidUntil || now <= new Date(pricingRule.offerValidUntil + "T23:59:59Z");
  const offerActive = Boolean(pricingRule.offerEnabled && validFromOk && validUntilOk && baseOffer < baseOriginal);

  const finalPrice = offerActive ? baseOffer : baseOriginal;
  const savings = offerActive ? Math.max(0, baseOriginal - baseOffer) : 0;

  return {
    originalPrice: baseOriginal,
    offerPrice: baseOffer,
    finalPrice,
    savings,
    offerActive,
    offerLabel: pricingRule.offerLabel || "SPECIAL OFFER",
    offerValidFrom: pricingRule.offerValidFrom || "",
    offerValidUntil: pricingRule.offerValidUntil || ""
  };
}

function createSeedDb() {
  const now = new Date().toISOString();
  return {
    systemSettings: {
      companyName: "S.N.R.S. GENXERAAI",
      tagline: "Where Curiosity Meets Clarity",
      website: "www.genxeraai.com",
      allowStudentRegistration: true,
      allowExternalCompanyPosts: false,
      maintenanceBanner: ""
    },
    pricingConfig: {
      internship: {
        originalPrice: 3000,
        offerPrice: 2000,
        offerEnabled: true,
        offerLabel: "SPECIAL OFFER",
        offerValidFrom: "2026-01-01",
        offerValidUntil: "2027-12-31"
      },
      course: {
        originalPrice: 20000,
        offerPrice: 15000,
        offerEnabled: true,
        offerLabel: "SPECIAL OFFER",
        offerValidFrom: "2026-01-01",
        offerValidUntil: "2027-12-31"
      }
    },
    users: [
      {
        id: "usr_aarav",
        email: "aarav@genxeraai.com",
        passwordHash: hashPassword("Student@123"),
        role: "ROLE_STUDENT",
        fullName: "Aarav Sharma",
        isActive: true,
        settings: { emailNotifications: true, portalAlerts: true },
        createdAt: "2026-11-15T10:00:00Z"
      },
      {
        id: "usr_priya",
        email: "priya@genxeraai.com",
        passwordHash: hashPassword("Student@123"),
        role: "ROLE_STUDENT",
        fullName: "Priya Menon",
        isActive: true,
        settings: { emailNotifications: true, portalAlerts: true },
        createdAt: "2026-11-22T12:00:00Z"
      }
    ],
    studentProfiles: [
      {
        id: "prof_aarav",
        userId: "usr_aarav",
        mobile: "+91 9876543210",
        college: "National Institute of Technology",
        degree: "B.Tech",
        department: "Computer Science & Engineering",
        graduationYear: 2027,
        location: "Bengaluru, India",
        skillsCsv: "Generative AI, Python, Java, Cloud Fundamentals",
        resumeUrl: "https://drive.google.com/file/d/demo-aarav-resume",
        githubUrl: "https://github.com/aarav-sharma",
        linkedinUrl: "https://linkedin.com/in/aarav-sharma",
        bio: "Undergraduate engineering student focused on practical software development and applied AI.",
        updatedAt: "2026-12-01T09:30:00Z"
      },
      {
        id: "prof_priya",
        userId: "usr_priya",
        mobile: "+91 9123456789",
        college: "Anna University",
        degree: "B.E.",
        department: "Electronics & Communication",
        graduationYear: 2026,
        location: "Chennai, India",
        skillsCsv: "Python, Embedded C, VLSI Basics, Cloud",
        resumeUrl: "https://drive.google.com/file/d/demo-priya-resume",
        githubUrl: "https://github.com/priya-menon",
        linkedinUrl: "https://linkedin.com/in/priya-menon",
        bio: "Engineering student building embedded and cloud-connected technical projects.",
        updatedAt: "2026-12-03T11:00:00Z"
      }
    ],
    internships: [
      {
        id: "int_genai",
        slug: "generative-ai-genai",
        title: "Generative AI (GenAI)",
        category: "Artificial Intelligence",
        shortDescription: "Build practical generative AI applications covering prompt workflows, LLM APIs, retrieval patterns, and guided capstone tasks.",
        technologiesCovered: ["Python", "LLM APIs", "Prompt Engineering", "RAG", "Evaluation"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "B.E. / B.Tech / B.Sc / MCA / M.Tech students & fresh graduates",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-01T09:00:00Z"
      },
      {
        id: "int_java_fs",
        slug: "java-full-stack-development",
        title: "Java Full Stack Development",
        category: "Full Stack Engineering",
        shortDescription: "Design and implement end-to-end enterprise web applications using Core Java, Spring Boot, REST APIs, and relational databases.",
        technologiesCovered: ["Java 17", "Spring Boot", "REST APIs", "MySQL", "HTML/CSS/JS"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "Engineering, CS, IT, or MCA students with basic programming familiarity",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-02T09:00:00Z"
      },
      {
        id: "int_python_fs",
        slug: "python-full-stack-development",
        title: "Python Full Stack Development",
        category: "Full Stack Engineering",
        shortDescription: "Develop full-stack web solutions with Python backends, structured APIs, database modeling, and responsive frontend views.",
        technologiesCovered: ["Python", "Django / FastAPI", "SQL", "REST APIs", "Frontend UI"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "Students from CS, IT, or allied technical disciplines",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-03T09:00:00Z"
      },
      {
        id: "int_devops",
        slug: "devops",
        title: "DevOps",
        category: "Cloud & DevOps",
        shortDescription: "Practice Linux administration, CI/CD pipelines, containerization, infrastructure automation, and deployment monitoring.",
        technologiesCovered: ["Linux", "Git", "Docker", "CI/CD", "Kubernetes Basics"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "Students and graduates interested in cloud operations & automation",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-04T09:00:00Z"
      },
      {
        id: "int_salesforce",
        slug: "salesforce",
        title: "Salesforce",
        category: "Enterprise CRM",
        shortDescription: "Gain hands-on exposure to Salesforce administration, data modeling, Apex fundamentals, and Lightning workflow automation.",
        technologiesCovered: ["Salesforce Admin", "SOQL", "Apex Basics", "Flows", "Lightning UI"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "Graduates and final-year students across technical & analytical streams",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-05T09:00:00Z"
      },
      {
        id: "int_azure",
        slug: "microsoft-azure",
        title: "Microsoft Azure",
        category: "Cloud & DevOps",
        shortDescription: "Learn Azure core cloud services, virtual networks, app services, identity access control, and cloud storage architecture.",
        technologiesCovered: ["Azure VMs", "App Service", "Azure Storage", "Entra ID", "ARM / CLI"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "Students and graduates pursuing cloud engineering roles",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-06T09:00:00Z"
      },
      {
        id: "int_gcp",
        slug: "google-cloud-platform-gcp",
        title: "Google Cloud Platform (GCP)",
        category: "Cloud & DevOps",
        shortDescription: "Explore GCP compute, Cloud Run, Cloud Storage, IAM security, and managed data services through guided labs.",
        technologiesCovered: ["Compute Engine", "Cloud Run", "Cloud Storage", "IAM", "gcloud CLI"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "Technical students interested in cloud-native infrastructure",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-07T09:00:00Z"
      },
      {
        id: "int_vlsi",
        slug: "vlsi",
        title: "VLSI",
        category: "Semiconductor & Hardware",
        shortDescription: "Work on digital logic design, RTL coding in Verilog/SystemVerilog, simulation testbenches, and synthesis fundamentals.",
        technologiesCovered: ["Verilog HDL", "Digital Design", "RTL Simulation", "Testbenches", "Timing Basics"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "ECE, EEE, EIE, and VLSI engineering students",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-08T09:00:00Z"
      },
      {
        id: "int_embedded",
        slug: "embedded-systems",
        title: "Embedded Systems",
        category: "Semiconductor & Hardware",
        shortDescription: "Develop firmware fundamentals using Embedded C, microcontroller interfacing, communication protocols, and sensor integration.",
        technologiesCovered: ["Embedded C", "Microcontrollers", "UART / SPI / I2C", "GPIO", "RTOS Basics"],
        duration: "Admin Configurable (8–12 Weeks)",
        mode: "Remote / Hybrid",
        eligibility: "ECE, EEE, Mechatronics, and Robotics engineering students",
        applyDeadline: "2027-02-28",
        availabilityStatus: "Applications Open",
        useCustomPricing: false,
        customOriginalPrice: 3000,
        customOfferPrice: 2000,
        status: "published",
        createdByAdminId: "usr_admin",
        createdAt: "2026-11-09T09:00:00Z"
      }
    ],
    internshipApplications: [
      {
        id: "app_1",
        userId: "usr_aarav",
        internshipId: "int_genai",
        motivationAnswer: "I want to apply structured prompt engineering and retrieval workflows in real guided projects at S.N.R.S. GENXERAAI.",
        availabilityNote: "Available 20 hrs/week",
        resumeOverrideUrl: "",
        status: "Shortlisted",
        internalNotes: "Strong CS fundamentals and clear project motivation.",
        appliedAt: "2026-11-25T11:20:00Z",
        updatedAt: "2026-12-04T15:00:00Z"
      },
      {
        id: "app_2",
        userId: "usr_aarav",
        internshipId: "int_java_fs",
        motivationAnswer: "Built academic web projects in Java and SQL; looking to strengthen Spring Boot architecture skills.",
        availabilityNote: "Available immediately",
        resumeOverrideUrl: "",
        status: "Selected",
        internalNotes: "Approved for current Java Full Stack cohort.",
        appliedAt: "2026-11-18T10:00:00Z",
        updatedAt: "2026-12-06T12:00:00Z"
      },
      {
        id: "app_3",
        userId: "usr_priya",
        internshipId: "int_vlsi",
        motivationAnswer: "Completed digital electronics coursework and want structured RTL simulation experience.",
        availabilityNote: "Available evenings & weekends",
        resumeOverrideUrl: "",
        status: "Under Review",
        internalNotes: "Initial profile check completed.",
        appliedAt: "2026-11-28T09:00:00Z",
        updatedAt: "2026-12-05T14:20:00Z"
      }
    ],
    applicationStatusHistory: [
      { id: "ash_1", applicationId: "app_1", fromStatus: null, toStatus: "Applied", changedByUserId: "usr_aarav", note: "Application submitted by student", changedAt: "2026-11-25T11:20:00Z" },
      { id: "ash_2", applicationId: "app_1", fromStatus: "Applied", toStatus: "Under Review", changedByUserId: "usr_admin", note: "Assigned for technical review", changedAt: "2026-11-29T10:00:00Z" },
      { id: "ash_3", applicationId: "app_1", fromStatus: "Under Review", toStatus: "Shortlisted", changedByUserId: "usr_admin", note: "Shortlisted based on academic profile", changedAt: "2026-12-04T15:00:00Z" },
      { id: "ash_4", applicationId: "app_2", fromStatus: null, toStatus: "Applied", changedByUserId: "usr_aarav", note: "Application submitted by student", changedAt: "2026-11-18T10:00:00Z" },
      { id: "ash_5", applicationId: "app_2", fromStatus: "Applied", toStatus: "Selected", changedByUserId: "usr_admin", note: "Selected for Java Full Stack cohort", changedAt: "2026-12-06T12:00:00Z" },
      { id: "ash_6", applicationId: "app_3", fromStatus: null, toStatus: "Applied", changedByUserId: "usr_priya", note: "Application submitted by student", changedAt: "2026-11-28T09:00:00Z" },
      { id: "ash_7", applicationId: "app_3", fromStatus: "Applied", toStatus: "Under Review", changedByUserId: "usr_admin", note: "Under review by hardware mentor", changedAt: "2026-12-05T14:20:00Z" }
    ],
    courses: [
      {
        id: "crs_genai",
        slug: "generative-ai-genai",
        title: "Generative AI (GenAI)",
        category: "Artificial Intelligence",
        overview: "A structured technical course introducing foundational large language model concepts, prompt engineering, retrieval-augmented generation, and practical application design.",
        topicsCovered: ["LLM Foundations", "Prompt Engineering", "Embeddings & Vector Search", "RAG Pipelines", "Structured Outputs & Tool Use", "Evaluation & Safety"],
        learningObjectives: [
          "Understand how modern transformer-based language models process context and generate outputs",
          "Design reliable prompt templates and structured JSON workflows",
          "Build retrieval-augmented generation pipelines with grounded citations",
          "Evaluate GenAI applications for accuracy, clarity, and reliability"
        ],
        duration: "Admin Configured Schedule",
        eligibility: "Students, graduates, and aspiring AI developers",
        prerequisites: "Basic programming familiarity (Python recommended)",
        mode: "Instructor-Led Online / Hybrid",
        useCustomPricing: false,
        customOriginalPrice: 20000,
        customOfferPrice: 15000,
        status: "published",
        createdAt: "2026-11-01T09:00:00Z"
      },
      {
        id: "crs_java",
        slug: "java-programming",
        title: "Java Programming",
        category: "Programming & Software Engineering",
        overview: "Comprehensive Java programming course covering core syntax, object-oriented principles, collections, exception handling, concurrency, and database connectivity.",
        topicsCovered: ["Core Java Syntax", "Object-Oriented Programming", "Collections Framework", "Exception & File Handling", "Multithreading Basics", "JDBC & SQL Integration"],
        learningObjectives: [
          "Write clean, modular object-oriented Java programs",
          "Apply Java Collections, Generics, and Streams effectively",
          "Handle runtime exceptions and file I/O safely",
          "Connect Java applications to relational databases"
        ],
        duration: "Admin Configured Schedule",
        eligibility: "Beginners, engineering students, and software engineering aspirants",
        prerequisites: "No prior Java experience required; basic computer literacy",
        mode: "Instructor-Led Online / Hybrid",
        useCustomPricing: false,
        customOriginalPrice: 20000,
        customOfferPrice: 15000,
        status: "published",
        createdAt: "2026-11-02T09:00:00Z"
      },
      {
        id: "crs_python",
        slug: "python-programming",
        title: "Python Programming",
        category: "Programming & Software Engineering",
        overview: "Structured Python programming course from foundational syntax and data structures to modular scripting, APIs, and problem-solving for software and AI.",
        topicsCovered: ["Python Foundations", "Data Structures & Comprehensions", "Functions & Modules", "OOP in Python", "File I/O & JSON", "Working with APIs & Libraries"],
        learningObjectives: [
          "Master Python syntax, control flow, and built-in data structures",
          "Structure reusable code with functions, modules, and OOP",
          "Process files, JSON data, and external REST APIs cleanly",
          "Build a strong Python foundation for backend and AI workflows"
        ],
        duration: "Admin Configured Schedule",
        eligibility: "Students, freshers, and learners transitioning into software or AI",
        prerequisites: "None — starts from foundational programming concepts",
        mode: "Instructor-Led Online / Hybrid",
        useCustomPricing: false,
        customOriginalPrice: 20000,
        customOfferPrice: 15000,
        status: "published",
        createdAt: "2026-11-03T09:00:00Z"
      }
    ],
    courseModules: [
      { id: "mod_g1", courseId: "crs_genai", title: "Module 1: Introduction to Generative AI & LLMs", summary: "Tokens, embeddings, context windows, and model capabilities.", sortOrder: 1 },
      { id: "mod_g2", courseId: "crs_genai", title: "Module 2: Prompt Engineering & Structured Outputs", summary: "System prompts, few-shot patterns, and schema validation.", sortOrder: 2 },
      { id: "mod_g3", courseId: "crs_genai", title: "Module 3: Retrieval-Augmented Generation (RAG)", summary: "Document chunking, vector retrieval, and grounded answers.", sortOrder: 3 },
      { id: "mod_g4", courseId: "crs_genai", title: "Module 4: Application Integration & Evaluation", summary: "Tool calling, error handling, and response evaluation.", sortOrder: 4 },

      { id: "mod_j1", courseId: "crs_java", title: "Module 1: Java Fundamentals & Control Flow", summary: "JVM architecture, data types, operators, and loops.", sortOrder: 1 },
      { id: "mod_j2", courseId: "crs_java", title: "Module 2: Object-Oriented Programming in Java", summary: "Classes, inheritance, polymorphism, interfaces, and packages.", sortOrder: 2 },
      { id: "mod_j3", courseId: "crs_java", title: "Module 3: Collections, Generics & Exceptions", summary: "Lists, Maps, Sets, Streams, and robust error handling.", sortOrder: 3 },
      { id: "mod_j4", courseId: "crs_java", title: "Module 4: File I/O, Multithreading & JDBC", summary: "Streams, threads, and relational database connectivity.", sortOrder: 4 },

      { id: "mod_p1", courseId: "crs_python", title: "Module 1: Python Syntax, Variables & Control Flow", summary: "Interpreters, expressions, conditions, and iteration.", sortOrder: 1 },
      { id: "mod_p2", courseId: "crs_python", title: "Module 2: Lists, Tuples, Sets & Dictionaries", summary: "Idiomatic data structures and comprehensions.", sortOrder: 2 },
      { id: "mod_p3", courseId: "crs_python", title: "Module 3: Functions, Modules & OOP", summary: "Reusable modules, virtual environments, and classes.", sortOrder: 3 },
      { id: "mod_p4", courseId: "crs_python", title: "Module 4: Files, JSON & API Scripting", summary: "Parsing structured data and integrating web APIs.", sortOrder: 4 }
    ],
    learningResources: [
      {
        id: "res_1",
        courseId: "crs_genai",
        moduleId: "mod_g1",
        title: "GenAI Foundations & Prompt Engineering Workbook",
        resourceType: "guide",
        url: "https://www.genxeraai.com",
        description: "Official structured study notes for LLM fundamentals and prompt patterns.",
        createdAt: now
      },
      {
        id: "res_2",
        courseId: "crs_genai",
        moduleId: "mod_g3",
        title: "RAG Architecture Reference Lab",
        resourceType: "lab",
        url: "https://www.genxeraai.com",
        description: "Guided retrieval and chunking reference material.",
        createdAt: now
      },
      {
        id: "res_3",
        courseId: "crs_python",
        moduleId: "mod_p2",
        title: "Python Data Structures Practice Sheet",
        resourceType: "exercise",
        url: "https://www.genxeraai.com",
        description: "Curated coding exercises on Python lists, dicts, and functions.",
        createdAt: now
      },
      {
        id: "res_4",
        courseId: "crs_java",
        moduleId: "mod_j2",
        title: "Java OOP Design Patterns Primer",
        resourceType: "guide",
        url: "https://www.genxeraai.com",
        description: "Reference examples on interfaces, abstraction, and clean Java design.",
        createdAt: now
      }
    ],
    courseEnrollments: [
      {
        id: "enr_1",
        userId: "usr_aarav",
        courseId: "crs_genai",
        quotedOriginalPrice: 20000,
        quotedOfferPrice: 15000,
        paymentState: "pending_offline_settlement",
        status: "Active",
        learningObjectiveNote: "Want to strengthen applied RAG and LLM evaluation skills.",
        completedModuleIds: ["mod_g1", "mod_g2"],
        progressPct: 50,
        enrolledAt: "2026-11-20T14:00:00Z",
        updatedAt: "2026-12-02T10:00:00Z",
        completedAt: null
      },
      {
        id: "enr_2",
        userId: "usr_aarav",
        courseId: "crs_python",
        quotedOriginalPrice: 20000,
        quotedOfferPrice: 15000,
        paymentState: "settled_offline",
        status: "Completed",
        learningObjectiveNote: "Building strong Python scripting foundations.",
        completedModuleIds: ["mod_p1", "mod_p2", "mod_p3", "mod_p4"],
        progressPct: 100,
        enrolledAt: "2026-11-16T09:00:00Z",
        updatedAt: "2026-11-28T17:15:00Z",
        completedAt: "2026-11-28T17:15:00Z"
      },
      {
        id: "enr_3",
        userId: "usr_priya",
        courseId: "crs_java",
        quotedOriginalPrice: 20000,
        quotedOfferPrice: 15000,
        paymentState: "pending_offline_settlement",
        status: "Enrollment Submitted",
        learningObjectiveNote: "Preparing for backend Java engineering.",
        completedModuleIds: [],
        progressPct: 0,
        enrolledAt: "2026-12-07T08:30:00Z",
        updatedAt: "2026-12-07T08:30:00Z",
        completedAt: null
      }
    ],
    enrollmentStatusHistory: [
      { id: "esh_1", enrollmentId: "enr_1", fromStatus: null, toStatus: "Enrollment Submitted", changedByUserId: "usr_aarav", note: "Student submitted course enrollment", changedAt: "2026-11-20T14:00:00Z" },
      { id: "esh_2", enrollmentId: "enr_1", fromStatus: "Enrollment Submitted", toStatus: "Approved", changedByUserId: "usr_admin", note: "Approved by S.N.R.S. GENXERAAI admin", changedAt: "2026-11-21T10:00:00Z" },
      { id: "esh_3", enrollmentId: "enr_1", fromStatus: "Approved", toStatus: "Active", changedByUserId: "usr_admin", note: "Activated course access", changedAt: "2026-11-22T11:00:00Z" },
      { id: "esh_4", enrollmentId: "enr_2", fromStatus: null, toStatus: "Enrollment Submitted", changedByUserId: "usr_aarav", note: "Student submitted course enrollment", changedAt: "2026-11-16T09:00:00Z" },
      { id: "esh_5", enrollmentId: "enr_2", fromStatus: "Active", toStatus: "Completed", changedByUserId: "usr_admin", note: "Completed all modules and approved", changedAt: "2026-11-28T17:15:00Z" },
      { id: "esh_6", enrollmentId: "enr_3", fromStatus: null, toStatus: "Enrollment Submitted", changedByUserId: "usr_priya", note: "Student submitted course enrollment", changedAt: "2026-12-07T08:30:00Z" }
    ],
    certificates: [
      {
        id: "cert_1",
        certificateCode: "SNRS-GX-2026-PY01",
        userId: "usr_aarav",
        courseId: "crs_python",
        enrollmentId: "enr_2",
        issuedByUserId: "usr_admin",
        status: "issued",
        notes: "Authorized completion certificate approved by S.N.R.S. GENXERAAI administration.",
        issuedAt: "2026-11-28T17:15:00Z"
      }
    ],
    notifications: [
      {
        id: "ntf_1",
        userId: "usr_aarav",
        category: "internship",
        title: "Selected: Java Full Stack Development Internship",
        message: "Your application for the Java Full Stack Development internship has been marked Selected by S.N.R.S. GENXERAAI.",
        linkUrl: "dashboard.html?tab=applications",
        isRead: false,
        createdAt: "2026-12-06T12:00:00Z"
      },
      {
        id: "ntf_2",
        userId: "usr_aarav",
        category: "internship",
        title: "Shortlisted: Generative AI (GenAI) Internship",
        message: "Your Generative AI (GenAI) internship application has moved to Shortlisted.",
        linkUrl: "dashboard.html?tab=applications",
        isRead: false,
        createdAt: "2026-12-04T15:00:00Z"
      },
      {
        id: "ntf_3",
        userId: "usr_aarav",
        category: "certificate",
        title: "Certificate Issued: Python Programming",
        message: "An official S.N.R.S. GENXERAAI certificate (SNRS-GX-2026-PY01) has been issued to your account.",
        linkUrl: "dashboard.html?tab=certificates",
        isRead: true,
        createdAt: "2026-11-28T17:15:00Z"
      }
    ],
    contactInquiries: []
  };
}

function ensureInitialAdmin(db) {
  let changed = false;
  const adminEmail = String(process.env.ADMIN_EMAIL || "genxeraai@gmail.com").trim().toLowerCase();

  // Normalize legacy student/admin role names cleanly
  db.users.forEach((u) => {
    if (u.role === "student") {
      u.role = "ROLE_STUDENT";
      changed = true;
    } else if (u.role === "admin") {
      u.role = "ROLE_ADMIN";
      changed = true;
    }
  });

  const adminPassword = String(process.env.ADMIN_PASSWORD || "");
  const existingAdmin = db.users.find((u) => u.role === "ROLE_ADMIN" || u.email.toLowerCase() === adminEmail);

  // Create initial admin ONLY if not already present and ADMIN_PASSWORD env var is configured.
  // Never overwrite an existing admin password on restart.
  if (!existingAdmin) {
    if (!adminEmail || !adminPassword) {
      console.warn("[AUTH] Initial administrator account not created: set ADMIN_EMAIL and ADMIN_PASSWORD in .env or OS environment variables.");
    } else {
      db.users.unshift({
        id: "usr_admin",
        email: adminEmail,
        passwordHash: hashPassword(adminPassword),
        role: "ROLE_ADMIN",
        fullName: "S.N.R.S. GENXERAAI Administrator",
        isActive: true,
        settings: { emailNotifications: true, portalAlerts: true },
        createdAt: new Date().toISOString()
      });
      console.info(`[AUTH] Initial administrator account initialized for ${adminEmail} (ROLE_ADMIN).`);
      changed = true;
    }
  }

  if (changed) saveDb(db);
  return db;
}

function loadDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedDb();
    saveDb(seed);
    return ensureInitialAdmin(seed);
  }
  const parsed = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
  if (!parsed.pricingConfig || !parsed.systemSettings || !parsed.systemSettings.companyName) {
    const fresh = createSeedDb();
    saveDb(fresh);
    return ensureInitialAdmin(fresh);
  }
  return ensureInitialAdmin(parsed);
}

function saveDb(db) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_PATH + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_PATH);
}

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    ...extraHeaders
  });
  res.end(payload);
}

function getClientIp(req) {
  const xff = req.headers["x-forwarded-for"];
  if (xff) return String(xff).split(",")[0].trim();
  return (req.socket && req.socket.remoteAddress) || "unknown";
}

function checkLoginRateLimit(ip, email) {
  const key = `${ip}:${String(email || "").toLowerCase()}`;
  const now = Date.now();
  const entry = LOGIN_ATTEMPTS.get(key);
  if (!entry) return { allowed: true };
  const recent = entry.filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length === 0) {
    LOGIN_ATTEMPTS.delete(key);
    return { allowed: true };
  }
  LOGIN_ATTEMPTS.set(key, recent);
  if (recent.length >= MAX_FAILED_LOGINS) {
    const retryAfterSec = Math.ceil((LOGIN_WINDOW_MS - (now - recent[0])) / 1000);
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true };
}

function recordFailedLogin(ip, email) {
  const key = `${ip}:${String(email || "").toLowerCase()}`;
  const now = Date.now();
  const recent = (LOGIN_ATTEMPTS.get(key) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);
  LOGIN_ATTEMPTS.set(key, recent);
}

function clearFailedLogins(ip, email) {
  LOGIN_ATTEMPTS.delete(`${ip}:${String(email || "").toLowerCase()}`);
}

function parseCookies(req) {
  const raw = req.headers.cookie || "";
  const out = {};
  raw.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

function buildAuthCookie(req, token, maxAgeSec) {
  const isSecure =
    process.env.NODE_ENV === "production" || req.headers["x-forwarded-proto"] === "https";
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAgeSec}`
  ];
  if (isSecure) parts.push("Secure");
  return parts.join("; ");
}

function parseBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === "object" && req.body !== null) return Promise.resolve(req.body);
    if (typeof req.body === "string") {
      try {
        return Promise.resolve(req.body.trim() ? JSON.parse(req.body) : {});
      } catch {
        return Promise.reject(new Error("Invalid JSON body"));
      }
    }
  }
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

function computeProfileCompleteness(user, profile) {
  const checks = [
    Boolean(user && user.fullName && user.fullName.trim()),
    Boolean(profile && profile.mobile && profile.mobile.trim()),
    Boolean(profile && profile.college && profile.college.trim()),
    Boolean(profile && profile.degree && profile.degree.trim()),
    Boolean(profile && profile.department && profile.department.trim()),
    Boolean(profile && profile.graduationYear),
    Boolean(profile && profile.location && profile.location.trim()),
    Boolean(profile && profile.resumeUrl && profile.resumeUrl.trim())
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function pushNotification(db, { userId, category, title, message, linkUrl }) {
  db.notifications.unshift({
    id: uid("ntf"),
    userId,
    category: category || "system",
    title,
    message,
    linkUrl: linkUrl || "dashboard.html",
    isRead: false,
    createdAt: new Date().toISOString()
  });
}

function authenticateRequest(req, db) {
  const auth = req.headers.authorization || "";
  let token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : null;
  if (!token) {
    const cookies = parseCookies(req);
    token = cookies[AUTH_COOKIE_NAME] || null;
  }
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded || !decoded.userId) return null;
  const user = db.users.find((u) => u.id === decoded.userId);
  if (!user || !user.isActive) return null;
  return user;
}

function formatInternship(db, item) {
  return {
    ...item,
    pricing: resolvePricing(db.pricingConfig.internship, item)
  };
}

function formatCourse(db, course) {
  const modules = db.courseModules
    .filter((m) => m.courseId === course.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const resources = db.learningResources.filter((r) => r.courseId === course.id);
  return {
    ...course,
    pricing: resolvePricing(db.pricingConfig.course, course),
    modules,
    resourcesCount: resources.length
  };
}

function enrichApplication(db, app) {
  const rawInt = db.internships.find((i) => i.id === app.internshipId);
  const internship = rawInt ? formatInternship(db, rawInt) : null;
  const student = sanitizeUser(db.users.find((u) => u.id === app.userId));
  const studentProfile = db.studentProfiles.find((p) => p.userId === app.userId) || null;
  const history = db.applicationStatusHistory
    .filter((h) => h.applicationId === app.id)
    .sort((a, b) => a.changedAt.localeCompare(b.changedAt));
  return { ...app, internship, student, studentProfile, history };
}

function enrichEnrollment(db, enr) {
  const rawCourse = db.courses.find((c) => c.id === enr.courseId);
  const course = rawCourse ? formatCourse(db, rawCourse) : null;
  const modules = course ? course.modules : [];
  const student = sanitizeUser(db.users.find((u) => u.id === enr.userId));
  const studentProfile = db.studentProfiles.find((p) => p.userId === enr.userId) || null;
  const history = db.enrollmentStatusHistory
    .filter((h) => h.enrollmentId === enr.id)
    .sort((a, b) => a.changedAt.localeCompare(b.changedAt));
  const certificate = db.certificates.find((c) => c.enrollmentId === enr.id && c.status === "issued") || null;
  return { ...enr, course, modules, student, studentProfile, history, certificate };
}

async function handleApi(req, res, urlObj) {
  const method = req.method;
  const pathname = urlObj.pathname;

  if (pathname === "/api/__forbidden") {
    return sendJson(res, 403, { error: "Forbidden" });
  }

  if (method === "GET" && pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, status: "healthy", company: "S.N.R.S. GENXERAAI" });
  }

  const db = loadDb();
  const currentUser = authenticateRequest(req, db);

  // Public settings & centralized pricing (Single Source of Truth)
  if (method === "GET" && pathname === "/api/public/settings") {
    return sendJson(res, 200, {
      settings: db.systemSettings,
      pricing: {
        internship: resolvePricing(db.pricingConfig.internship, null),
        course: resolvePricing(db.pricingConfig.course, null),
        rawConfig: db.pricingConfig
      }
    });
  }

  // Contact Inquiry Submission
  if (method === "POST" && pathname === "/api/public/contact") {
    const body = await parseBody(req);
    const name = String(body.name || "").trim();
    const mobile = String(body.mobile || "").trim();
    const email = String(body.email || "").trim();
    const enquiryType = String(body.enquiryType || "General Enquiry").trim();
    const subject = String(body.subject || "").trim();
    const message = String(body.message || "").trim();
    if (!name || !isValidMobile(mobile) || !isValidEmail(email) || !subject || !message) {
      return sendJson(res, 400, { error: "Please provide a valid name, 10+ digit mobile number, email address, subject, and message." });
    }
    const inquiry = {
      id: uid("inq"),
      name,
      mobile,
      email,
      enquiryType,
      subject,
      message,
      createdAt: new Date().toISOString()
    };
    db.contactInquiries = db.contactInquiries || [];
    db.contactInquiries.unshift(inquiry);
    saveDb(db);
    return sendJson(res, 201, { ok: true, inquiry });
  }

  // Unified Student Registration (Single Account System)
  if (method === "POST" && pathname === "/api/auth/register") {
    if (!db.systemSettings.allowStudentRegistration) {
      return sendJson(res, 403, { error: "Student registration is currently disabled by administrator." });
    }
    const body = await parseBody(req);
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const mobile = String(body.mobile || "").trim();
    const password = String(body.password || "");
    const confirmPassword = String(body.confirmPassword || "");
    const college = String(body.college || "").trim();
    const degree = String(body.degree || "").trim();
    const department = String(body.department || "").trim();
    const graduationYear = Number(body.graduationYear);
    const location = String(body.location || "").trim();

    if (!fullName || !isValidEmail(email) || !isValidMobile(mobile)) {
      return sendJson(res, 400, { error: "Valid full name, email address, and 10+ digit mobile number are required." });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: "Password must be at least 6 characters long." });
    }
    if (password !== confirmPassword) {
      return sendJson(res, 400, { error: "Password and confirm password do not match." });
    }
    if (!college || !degree || !department || !graduationYear || !location) {
      return sendJson(res, 400, { error: "College/University, Degree, Department, Graduation Year, and Location are required." });
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return sendJson(res, 409, { error: "An account with this email address already exists." });
    }

    const now = new Date().toISOString();
    const user = {
      id: uid("usr"),
      email,
      passwordHash: hashPassword(password),
      role: "ROLE_STUDENT",
      fullName,
      isActive: true,
      settings: { emailNotifications: true, portalAlerts: true },
      createdAt: now
    };
    const profile = {
      id: uid("prof"),
      userId: user.id,
      mobile,
      college,
      degree,
      department,
      graduationYear,
      location,
      skillsCsv: "",
      resumeUrl: "",
      githubUrl: "",
      linkedinUrl: "",
      bio: "",
      updatedAt: now
    };
    db.users.push(user);
    db.studentProfiles.push(profile);
    pushNotification(db, {
      userId: user.id,
      category: "system",
      title: "Welcome to S.N.R.S. GENXERAAI",
      message: "Your single student account is active for both Internship Programs and Technical Courses.",
      linkUrl: "dashboard.html?tab=profile"
    });
    saveDb(db);
    const token = signToken({ userId: user.id, role: user.role }, 1000 * 60 * 60 * 24);
    return sendJson(
      res,
      201,
      { token, user: sanitizeUser(user), profile },
      { "Set-Cookie": buildAuthCookie(req, token, 86400) }
    );
  }

  // Student Login (Rate-limited; admins must authenticate via /api/auth/admin/login)
  if (method === "POST" && pathname === "/api/auth/login") {
    const body = await parseBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const ip = getClientIp(req);
    const rl = checkLoginRateLimit(ip, email);
    if (!rl.allowed) {
      return sendJson(
        res,
        429,
        { error: "Too many login attempts. Please try again later." },
        { "Retry-After": String(rl.retryAfterSec) }
      );
    }
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      recordFailedLogin(ip, email);
      return sendJson(res, 401, { error: "Invalid email address or password." });
    }
    if (!user.isActive) {
      return sendJson(res, 403, { error: "This account has been deactivated by an administrator." });
    }
    if (isAdminUser(user)) {
      return sendJson(res, 403, { error: "Administrators must sign in through the dedicated Admin Login page." });
    }
    clearFailedLogins(ip, email);
    const profile = db.studentProfiles.find((p) => p.userId === user.id) || null;
    const token = signToken({ userId: user.id, role: user.role }, 1000 * 60 * 60 * 24);
    return sendJson(
      res,
      200,
      { token, user: sanitizeUser(user), profile },
      { "Set-Cookie": buildAuthCookie(req, token, 86400) }
    );
  }

  // Dedicated Secure Administrator Login (Rate-limited, ROLE_ADMIN enforced, 1h JWT)
  if (method === "POST" && pathname === "/api/auth/admin/login") {
    const body = await parseBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const ip = getClientIp(req);
    const rl = checkLoginRateLimit(ip, email);
    if (!rl.allowed) {
      console.warn(`[AUTH] Admin login rate-limited for ${email || "unknown"} from ${ip}`);
      return sendJson(
        res,
        429,
        { error: "Too many administrator login attempts. Please try again later." },
        { "Retry-After": String(rl.retryAfterSec) }
      );
    }
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      recordFailedLogin(ip, email);
      console.warn(`[AUTH] Admin login failed: account not found for ${email || "empty"}`);
      return sendJson(res, 401, { error: "Invalid administrator credentials." });
    }
    if (!verifyPassword(password, user.passwordHash)) {
      recordFailedLogin(ip, email);
      console.warn(`[AUTH] Admin login failed: password mismatch for ${email}`);
      return sendJson(res, 401, { error: "Invalid administrator credentials." });
    }
    if (!user.isActive) {
      console.warn(`[AUTH] Admin login blocked: inactive account ${email}`);
      return sendJson(res, 403, { error: "Administrator account is inactive." });
    }
    if (!isAdminUser(user)) {
      recordFailedLogin(ip, email);
      console.warn(`[AUTH] Admin login denied: non-admin role for ${email}`);
      return sendJson(res, 403, { error: "Access denied. Administrator role required." });
    }
    clearFailedLogins(ip, email);
    const token = signToken({ userId: user.id, role: user.role }, 1000 * 60 * 60);
    return sendJson(
      res,
      200,
      { token, user: sanitizeUser(user) },
      { "Set-Cookie": buildAuthCookie(req, token, 3600) }
    );
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    return sendJson(res, 200, { ok: true }, { "Set-Cookie": buildAuthCookie(req, "", 0) });
  }

  if (method === "GET" && pathname === "/api/auth/me") {
    if (!currentUser) return sendJson(res, 401, { error: "Authentication required." });
    const profile = db.studentProfiles.find((p) => p.userId === currentUser.id) || null;
    const completeness = isStudentUser(currentUser) ? computeProfileCompleteness(currentUser, profile) : 100;
    return sendJson(res, 200, { user: sanitizeUser(currentUser), profile, completeness });
  }

  // Public Internships (Only published, unless admin)
  if (method === "GET" && pathname === "/api/internships") {
    const includeUnpublished = isAdminUser(currentUser);
    const list = db.internships
      .filter((i) => includeUnpublished || i.status === "published")
      .map((i) => formatInternship(db, i));
    return sendJson(res, 200, { internships: list });
  }

  const singleIntMatch = pathname.match(/^\/api\/internships\/([^/]+)$/);
  if (method === "GET" && singleIntMatch) {
    const item = db.internships.find(
      (i) => (i.id === singleIntMatch[1] || i.slug === singleIntMatch[1]) && (i.status === "published" || isAdminUser(currentUser))
    );
    if (!item) return sendJson(res, 404, { error: "Internship program not found." });
    return sendJson(res, 200, { internship: formatInternship(db, item) });
  }

  // Public Courses (Only published, unless admin)
  if (method === "GET" && pathname === "/api/courses") {
    const includeUnpublished = isAdminUser(currentUser);
    const list = db.courses
      .filter((c) => includeUnpublished || c.status === "published")
      .map((c) => formatCourse(db, c));
    return sendJson(res, 200, { courses: list });
  }

  const singleCourseMatch = pathname.match(/^\/api\/courses\/([^/]+)$/);
  if (method === "GET" && singleCourseMatch) {
    const item = db.courses.find(
      (c) => (c.id === singleCourseMatch[1] || c.slug === singleCourseMatch[1]) && (c.status === "published" || isAdminUser(currentUser))
    );
    if (!item) return sendJson(res, 404, { error: "Course not found." });
    return sendJson(res, 200, { course: formatCourse(db, item) });
  }

  // Authenticated routes below
  if (!currentUser) {
    return sendJson(res, 401, { error: "Authentication required." });
  }

  // Update Own Student Profile
  if (method === "PUT" && pathname === "/api/student/profile") {
    const body = await parseBody(req);
    if (body.mobile && !isValidMobile(body.mobile)) {
      return sendJson(res, 400, { error: "Please enter a valid 10+ digit mobile number." });
    }
    if (body.fullName && String(body.fullName).trim()) {
      currentUser.fullName = String(body.fullName).trim();
    }
    let profile = db.studentProfiles.find((p) => p.userId === currentUser.id);
    if (!profile) {
      profile = { id: uid("prof"), userId: currentUser.id };
      db.studentProfiles.push(profile);
    }
    profile.mobile = String(body.mobile || profile.mobile || "").trim();
    profile.college = String(body.college || "").trim();
    profile.degree = String(body.degree || "").trim();
    profile.department = String(body.department || "").trim();
    profile.graduationYear = Number(body.graduationYear) || 2027;
    profile.location = String(body.location || "").trim();
    profile.skillsCsv = String(body.skillsCsv || "").trim();
    profile.resumeUrl = String(body.resumeUrl || "").trim();
    profile.githubUrl = String(body.githubUrl || "").trim();
    profile.linkedinUrl = String(body.linkedinUrl || "").trim();
    profile.bio = String(body.bio || "").trim();
    profile.updatedAt = new Date().toISOString();
    saveDb(db);
    return sendJson(res, 200, {
      user: sanitizeUser(currentUser),
      profile,
      completeness: computeProfileCompleteness(currentUser, profile)
    });
  }

  // Account Settings
  if (method === "PUT" && pathname === "/api/account/settings") {
    const body = await parseBody(req);
    currentUser.settings = {
      emailNotifications: Boolean(body.emailNotifications),
      portalAlerts: Boolean(body.portalAlerts)
    };
    if (body.newPassword) {
      if (!body.currentPassword || !verifyPassword(body.currentPassword, currentUser.passwordHash)) {
        return sendJson(res, 400, { error: "Current password is incorrect." });
      }
      if (String(body.newPassword).length < 6) {
        return sendJson(res, 400, { error: "New password must be at least 6 characters." });
      }
      currentUser.passwordHash = hashPassword(body.newPassword);
    }
    saveDb(db);
    return sendJson(res, 200, { user: sanitizeUser(currentUser) });
  }

  // Unified Student Dashboard Payload
  if (method === "GET" && pathname === "/api/student/dashboard") {
    const profile = db.studentProfiles.find((p) => p.userId === currentUser.id) || null;
    const completeness = computeProfileCompleteness(currentUser, profile);
    const applications = db.internshipApplications
      .filter((a) => a.userId === currentUser.id)
      .map((a) => enrichApplication(db, a));
    const enrollments = db.courseEnrollments
      .filter((e) => e.userId === currentUser.id)
      .map((e) => enrichEnrollment(db, e));

    const activeCourseIds = new Set(
      enrollments.filter((e) => ["Approved", "Active", "Completed"].includes(e.status)).map((e) => e.courseId)
    );
    const learningResources = db.learningResources
      .filter((r) => activeCourseIds.has(r.courseId))
      .map((r) => ({
        ...r,
        courseTitle: (db.courses.find((c) => c.id === r.courseId) || {}).title || "",
        moduleTitle: (db.courseModules.find((m) => m.id === r.moduleId) || {}).title || ""
      }));

    const certificates = db.certificates
      .filter((c) => c.userId === currentUser.id && c.status === "issued")
      .map((c) => ({
        ...c,
        courseTitle: (db.courses.find((cr) => cr.id === c.courseId) || {}).title || "",
        studentName: currentUser.fullName,
        studentEmail: currentUser.email
      }));

    const notifications = db.notifications
      .filter((n) => n.userId === currentUser.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return sendJson(res, 200, {
      user: sanitizeUser(currentUser),
      profile,
      completeness,
      stats: {
        internships: {
          total: applications.length,
          pending: applications.filter((a) => ["Applied", "Under Review", "Shortlisted"].includes(a.status)).length,
          selected: applications.filter((a) => a.status === "Selected").length
        },
        courses: {
          total: enrollments.length,
          active: enrollments.filter((e) => ["Approved", "Active"].includes(e.status)).length,
          completed: enrollments.filter((e) => e.status === "Completed").length,
          certificates: certificates.length
        },
        unreadNotifications: notifications.filter((n) => !n.isRead).length
      },
      applications,
      enrollments,
      learningResources,
      certificates,
      notifications
    });
  }

  // Internship Application Submission (Separate entity referencing userId; no duplicated student details)
  if (method === "POST" && pathname === "/api/internship-applications") {
    if (!isStudentUser(currentUser)) {
      return sendJson(res, 403, { error: "Only student accounts can submit internship applications." });
    }
    const body = await parseBody(req);
    const internshipId = String(body.internshipId || "");
    const role = db.internships.find((i) => i.id === internshipId && i.status === "published");
    if (!role) return sendJson(res, 404, { error: "Internship program not found or unpublished." });

    if (role.availabilityStatus !== "Applications Open") {
      return sendJson(res, 400, { error: "Applications are currently closed for this internship." });
    }

    if (db.internshipApplications.some((a) => a.userId === currentUser.id && a.internshipId === internshipId)) {
      return sendJson(res, 409, { error: "You have already applied for this internship program." });
    }
    const motivationAnswer = String(body.motivationAnswer || "").trim();
    const availabilityNote = String(body.availabilityNote || "").trim();
    const skills = String(body.skills || "").trim();
    const previousExperience = String(body.previousExperience || "").trim();
    const additionalMessage = String(body.additionalMessage || "").trim();
    if (!motivationAnswer || !availabilityNote) {
      return sendJson(res, 400, { error: "Statement of interest and availability are required." });
    }

    const now = new Date().toISOString();
    const app = {
      id: uid("app"),
      userId: currentUser.id,
      internshipId,
      skills,
      previousExperience,
      motivationAnswer,
      additionalMessage,
      availabilityNote,
      resumeOverrideUrl: String(body.resumeOverrideUrl || "").trim(),
      status: "Applied",
      internalNotes: "",
      appliedAt: now,
      updatedAt: now
    };
    db.internshipApplications.push(app);
    db.applicationStatusHistory.push({
      id: uid("ash"),
      applicationId: app.id,
      fromStatus: null,
      toStatus: "Applied",
      changedByUserId: currentUser.id,
      note: "Application submitted by student",
      changedAt: now
    });
    pushNotification(db, {
      userId: currentUser.id,
      category: "internship",
      title: `Application Received: ${role.title}`,
      message: "Your internship application status is now Applied.",
      linkUrl: "dashboard.html?tab=applications"
    });
    saveDb(db);
    return sendJson(res, 201, { application: enrichApplication(db, app) });
  }

  // Course Enrollment Request Submission (No online payment; admin reviews)
  if (method === "POST" && pathname === "/api/course-enrollments") {
    if (!isStudentUser(currentUser)) {
      return sendJson(res, 403, { error: "Only student accounts can submit course enrollments." });
    }
    const body = await parseBody(req);
    const courseId = String(body.courseId || "");
    const course = db.courses.find((c) => c.id === courseId && c.status === "published");
    if (!course) return sendJson(res, 404, { error: "Course not found or unpublished." });

    const existing = db.courseEnrollments.find((e) => e.userId === currentUser.id && e.courseId === courseId);
    if (existing) {
      return sendJson(res, 409, { error: "You have already submitted an enrollment for this course." });
    }

    const pricing = resolvePricing(db.pricingConfig.course, course);
    const now = new Date().toISOString();
    const enrollment = {
      id: uid("enr"),
      userId: currentUser.id,
      courseId,
      quotedOriginalPrice: pricing.originalPrice,
      quotedOfferPrice: pricing.finalPrice,
      paymentState: "pending_offline_settlement",
      status: "Enrollment Submitted",
      skillLevel: String(body.skillLevel || "").trim(),
      learningObjectiveNote: String(body.learningObjectiveNote || "").trim(),
      additionalMessage: String(body.additionalMessage || "").trim(),
      completedModuleIds: [],
      progressPct: 0,
      enrolledAt: now,
      updatedAt: now,
      completedAt: null
    };
    db.courseEnrollments.push(enrollment);
    db.enrollmentStatusHistory.push({
      id: uid("esh"),
      enrollmentId: enrollment.id,
      fromStatus: null,
      toStatus: "Enrollment Submitted",
      changedByUserId: currentUser.id,
      note: "Enrollment request submitted for S.N.R.S. GENXERAAI admin review",
      changedAt: now
    });
    pushNotification(db, {
      userId: currentUser.id,
      category: "course",
      title: `Enrollment Submitted: ${course.title}`,
      message: "Your enrollment request is awaiting review by S.N.R.S. GENXERAAI administration.",
      linkUrl: "dashboard.html?tab=enrollments"
    });
    saveDb(db);
    return sendJson(res, 201, { enrollment: enrichEnrollment(db, enrollment) });
  }

  // Toggle Course Module Completion (Only allowed when Approved / Active / Completed)
  const modToggleMatch = pathname.match(/^\/api\/course-enrollments\/([^/]+)\/modules\/([^/]+)$/);
  if (method === "PATCH" && modToggleMatch) {
    const [, enrId, modId] = modToggleMatch;
    const enrollment = db.courseEnrollments.find((e) => e.id === enrId);
    if (!enrollment) return sendJson(res, 404, { error: "Enrollment not found." });
    if (enrollment.userId !== currentUser.id && !isAdminUser(currentUser)) {
      return sendJson(res, 403, { error: "Not authorized." });
    }
    if (!["Approved", "Active", "Completed"].includes(enrollment.status)) {
      return sendJson(res, 400, { error: "Course modules unlock after admin approval." });
    }
    const courseModules = db.courseModules.filter((m) => m.courseId === enrollment.courseId);
    if (!courseModules.some((m) => m.id === modId)) {
      return sendJson(res, 404, { error: "Module not found." });
    }
    const set = new Set(enrollment.completedModuleIds || []);
    if (set.has(modId)) set.delete(modId);
    else set.add(modId);
    enrollment.completedModuleIds = Array.from(set);
    enrollment.progressPct = Math.round((enrollment.completedModuleIds.length / (courseModules.length || 1)) * 100);
    if (enrollment.status === "Approved" && enrollment.completedModuleIds.length > 0) {
      enrollment.status = "Active";
      db.enrollmentStatusHistory.push({
        id: uid("esh"),
        enrollmentId: enrollment.id,
        fromStatus: "Approved",
        toStatus: "Active",
        changedByUserId: currentUser.id,
        note: "Student started module progress",
        changedAt: new Date().toISOString()
      });
    }
    enrollment.updatedAt = new Date().toISOString();
    saveDb(db);
    return sendJson(res, 200, { enrollment: enrichEnrollment(db, enrollment) });
  }

  // Notifications Read State
  if (method === "PATCH" && pathname === "/api/notifications/read-all") {
    db.notifications.forEach((n) => {
      if (n.userId === currentUser.id) n.isRead = true;
    });
    saveDb(db);
    return sendJson(res, 200, { ok: true });
  }

  const notifReadMatch = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (method === "PATCH" && notifReadMatch) {
    const notif = db.notifications.find((n) => n.id === notifReadMatch[1] && n.userId === currentUser.id);
    if (!notif) return sendJson(res, 404, { error: "Notification not found." });
    notif.isRead = true;
    saveDb(db);
    return sendJson(res, 200, { notification: notif });
  }

  // =========================================================================
  // CENTRALIZED ADMIN ROUTES (Strictly ROLE_ADMIN verified on server)
  // =========================================================================
  if (pathname.startsWith("/api/admin/")) {
    if (!isAdminUser(currentUser)) {
      return sendJson(res, 403, { error: "S.N.R.S. GENXERAAI administrator authorization required." });
    }

    // 1. Admin Overview & Analytics
    if (method === "GET" && pathname === "/api/admin/overview") {
      const students = db.users.filter((u) => isStudentUser(u)).map((u) => {
        const profile = db.studentProfiles.find((p) => p.userId === u.id) || null;
        return {
          ...sanitizeUser(u),
          profile,
          completeness: computeProfileCompleteness(u, profile),
          applicationCount: db.internshipApplications.filter((a) => a.userId === u.id).length,
          enrollmentCount: db.courseEnrollments.filter((e) => e.userId === u.id).length,
          certificateCount: db.certificates.filter((c) => c.userId === u.id && c.status === "issued").length
        };
      });

      const applicationsByStatus = {};
      APPLICATION_STATUSES.forEach((s) => (applicationsByStatus[s] = 0));
      db.internshipApplications.forEach((a) => {
        applicationsByStatus[a.status] = (applicationsByStatus[a.status] || 0) + 1;
      });

      const enrollmentsByStatus = {};
      ENROLLMENT_STATUSES.forEach((s) => (enrollmentsByStatus[s] = 0));
      db.courseEnrollments.forEach((e) => {
        enrollmentsByStatus[e.status] = (enrollmentsByStatus[e.status] || 0) + 1;
      });

      const coursesWithStats = db.courses.map((c) => {
        const base = formatCourse(db, c);
        const enrs = db.courseEnrollments.filter((e) => e.courseId === c.id);
        return {
          ...base,
          resources: db.learningResources.filter((r) => r.courseId === c.id),
          enrollmentCount: enrs.length
        };
      });

      const internshipsWithStats = db.internships.map((i) => ({
        ...formatInternship(db, i),
        applicationCount: db.internshipApplications.filter((a) => a.internshipId === i.id).length
      }));

      return sendJson(res, 200, {
        kpis: {
          totalStudents: students.length,
          totalInternships: db.internships.length,
          totalCourses: db.courses.length,
          totalApplications: db.internshipApplications.length,
          totalEnrollments: db.courseEnrollments.length,
          pendingApplications: db.internshipApplications.filter((a) => ["Applied", "Under Review"].includes(a.status)).length,
          pendingEnrollments: db.courseEnrollments.filter((e) => ["Enrollment Submitted", "Under Review"].includes(e.status)).length,
          issuedCertificates: db.certificates.filter((c) => c.status === "issued").length
        },
        analytics: { applicationsByStatus, enrollmentsByStatus },
        students,
        internships: internshipsWithStats,
        applications: db.internshipApplications.map((a) => enrichApplication(db, a)),
        courses: coursesWithStats,
        enrollments: db.courseEnrollments.map((e) => ({
          ...enrichEnrollment(db, e),
          student: sanitizeUser(db.users.find((u) => u.id === e.userId))
        })),
        certificates: db.certificates.map((c) => ({
          ...c,
          student: sanitizeUser(db.users.find((u) => u.id === c.userId)),
          course: db.courses.find((cr) => cr.id === c.courseId) || null
        })),
        notifications: db.notifications.slice(0, 50).map((n) => ({
          ...n,
          studentName: (db.users.find((u) => u.id === n.userId) || {}).fullName || n.userId
        })),
        contactInquiries: db.contactInquiries || [],
        pricingConfig: db.pricingConfig,
        systemSettings: db.systemSettings
      });
    }

    // 2. Student Management (Inspect & Edit Authorized Profile & Account)
    const adminStudentMatch = pathname.match(/^\/api\/admin\/students\/([^/]+)$/);
    if (method === "GET" && adminStudentMatch) {
      const student = db.users.find((u) => u.id === adminStudentMatch[1] && isStudentUser(u));
      if (!student) return sendJson(res, 404, { error: "Student not found." });
      const profile = db.studentProfiles.find((p) => p.userId === student.id) || null;
      return sendJson(res, 200, {
        student: sanitizeUser(student),
        profile,
        completeness: computeProfileCompleteness(student, profile),
        applications: db.internshipApplications.filter((a) => a.userId === student.id).map((a) => enrichApplication(db, a)),
        enrollments: db.courseEnrollments.filter((e) => e.userId === student.id).map((e) => enrichEnrollment(db, e)),
        certificates: db.certificates.filter((c) => c.userId === student.id)
      });
    }

    if (method === "PATCH" && adminStudentMatch) {
      const student = db.users.find((u) => u.id === adminStudentMatch[1] && isStudentUser(u));
      if (!student) return sendJson(res, 404, { error: "Student not found." });
      const body = await parseBody(req);
      if (typeof body.isActive === "boolean") student.isActive = body.isActive;
      if (body.fullName && String(body.fullName).trim()) student.fullName = String(body.fullName).trim();
      if (body.profile && typeof body.profile === "object") {
        const prof = db.studentProfiles.find((p) => p.userId === student.id);
        if (prof) {
          ["mobile", "college", "degree", "department", "location", "skillsCsv", "resumeUrl"].forEach((k) => {
            if (body.profile[k] !== undefined) prof[k] = String(body.profile[k]).trim();
          });
          if (body.profile.graduationYear) prof.graduationYear = Number(body.profile.graduationYear);
          prof.updatedAt = new Date().toISOString();
        }
      }
      saveDb(db);
      return sendJson(res, 200, { student: sanitizeUser(student) });
    }

    // 3. Internship Management (Create, Edit, Delete, Publish/Unpublish)
    if (method === "POST" && pathname === "/api/admin/internships") {
      const body = await parseBody(req);
      const title = String(body.title || "").trim();
      if (!title) return sendJson(res, 400, { error: "Internship title is required." });
      const internship = {
        id: uid("int"),
        slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-4),
        title,
        category: String(body.category || "Artificial Intelligence").trim(),
        shortDescription: String(body.shortDescription || "").trim(),
        technologiesCovered: Array.isArray(body.technologiesCovered)
          ? body.technologiesCovered
          : String(body.technologiesCovered || "").split(",").map((s) => s.trim()).filter(Boolean),
        duration: String(body.duration || "Admin Configurable (8–12 Weeks)").trim(),
        mode: String(body.mode || "Remote / Hybrid").trim(),
        eligibility: String(body.eligibility || "Engineering & Science students").trim(),
        applyDeadline: String(body.applyDeadline || "2027-03-31").trim(),
        availabilityStatus: body.availabilityStatus || "Applications Open",
        useCustomPricing: Boolean(body.useCustomPricing),
        customOriginalPrice: Number(body.customOriginalPrice) || db.pricingConfig.internship.originalPrice,
        customOfferPrice: Number(body.customOfferPrice) || db.pricingConfig.internship.offerPrice,
        status: body.status === "unpublished" ? "unpublished" : "published",
        createdByAdminId: currentUser.id,
        createdAt: new Date().toISOString()
      };
      db.internships.push(internship);
      saveDb(db);
      return sendJson(res, 201, { internship: formatInternship(db, internship) });
    }

    const adminInternMatch = pathname.match(/^\/api\/admin\/internships\/([^/]+)$/);
    if (method === "PATCH" && adminInternMatch) {
      const role = db.internships.find((i) => i.id === adminInternMatch[1]);
      if (!role) return sendJson(res, 404, { error: "Internship not found." });
      const body = await parseBody(req);
      ["title", "category", "shortDescription", "duration", "mode", "eligibility", "applyDeadline", "availabilityStatus"].forEach((k) => {
        if (body[k] !== undefined) role[k] = String(body[k]).trim();
      });
      if (body.technologiesCovered !== undefined) {
        role.technologiesCovered = Array.isArray(body.technologiesCovered)
          ? body.technologiesCovered
          : String(body.technologiesCovered).split(",").map((s) => s.trim()).filter(Boolean);
      }
      if (body.status === "published" || body.status === "unpublished") role.status = body.status;
      if (typeof body.useCustomPricing === "boolean") role.useCustomPricing = body.useCustomPricing;
      if (body.customOriginalPrice !== undefined) role.customOriginalPrice = Number(body.customOriginalPrice);
      if (body.customOfferPrice !== undefined) role.customOfferPrice = Number(body.customOfferPrice);
      saveDb(db);
      return sendJson(res, 200, { internship: formatInternship(db, role) });
    }

    if (method === "DELETE" && adminInternMatch) {
      const idx = db.internships.findIndex((i) => i.id === adminInternMatch[1]);
      if (idx === -1) return sendJson(res, 404, { error: "Internship not found." });
      db.internships.splice(idx, 1);
      saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    // 4. Internship Applications Status Transition + Notes + History
    const adminAppMatch = pathname.match(/^\/api\/admin\/internship-applications\/([^/]+)\/status$/);
    if (method === "PATCH" && adminAppMatch) {
      const app = db.internshipApplications.find((a) => a.id === adminAppMatch[1]);
      if (!app) return sendJson(res, 404, { error: "Application not found." });
      const body = await parseBody(req);
      const nextStatus = String(body.status || "");
      if (!APPLICATION_STATUSES.includes(nextStatus)) {
        return sendJson(res, 400, { error: "Invalid internship application status." });
      }
      const prevStatus = app.status;
      app.status = nextStatus;
      if (body.internalNotes !== undefined) app.internalNotes = String(body.internalNotes).trim();
      app.updatedAt = new Date().toISOString();
      db.applicationStatusHistory.push({
        id: uid("ash"),
        applicationId: app.id,
        fromStatus: prevStatus,
        toStatus: nextStatus,
        changedByUserId: currentUser.id,
        note: String(body.note || body.internalNotes || `Updated to ${nextStatus}`).trim(),
        changedAt: app.updatedAt
      });
      const role = db.internships.find((i) => i.id === app.internshipId);
      pushNotification(db, {
        userId: app.userId,
        category: "internship",
        title: `Application Update: ${role ? role.title : "Internship"}`,
        message: `Your internship application status is now "${nextStatus}".`,
        linkUrl: "dashboard.html?tab=applications"
      });
      saveDb(db);
      return sendJson(res, 200, { application: enrichApplication(db, app) });
    }

    // 5. Course Management (Create, Edit, Syllabus, Publish/Unpublish, Learning Resources)
    if (method === "POST" && pathname === "/api/admin/courses") {
      const body = await parseBody(req);
      const title = String(body.title || "").trim();
      if (!title) return sendJson(res, 400, { error: "Course title is required." });
      const course = {
        id: uid("crs"),
        slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-4),
        title,
        category: String(body.category || "Programming & Software Engineering").trim(),
        overview: String(body.overview || "").trim(),
        topicsCovered: Array.isArray(body.topicsCovered)
          ? body.topicsCovered
          : String(body.topicsCovered || "").split(",").map((s) => s.trim()).filter(Boolean),
        learningObjectives: Array.isArray(body.learningObjectives)
          ? body.learningObjectives
          : String(body.learningObjectives || "").split(",").map((s) => s.trim()).filter(Boolean),
        duration: String(body.duration || "Admin Configured Schedule").trim(),
        eligibility: String(body.eligibility || "Students & technical learners").trim(),
        prerequisites: String(body.prerequisites || "Basic computer literacy").trim(),
        mode: String(body.mode || "Instructor-Led Online / Hybrid").trim(),
        useCustomPricing: Boolean(body.useCustomPricing),
        customOriginalPrice: Number(body.customOriginalPrice) || db.pricingConfig.course.originalPrice,
        customOfferPrice: Number(body.customOfferPrice) || db.pricingConfig.course.offerPrice,
        status: body.status === "unpublished" ? "unpublished" : "published",
        createdAt: new Date().toISOString()
      };
      db.courses.push(course);

      const modulesInput = String(body.modulesText || "Module 1: Core Foundations, Module 2: Practical Exercises")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      modulesInput.forEach((mTitle, idx) => {
        db.courseModules.push({
          id: uid("mod"),
          courseId: course.id,
          title: mTitle,
          summary: "Admin-configured syllabus module",
          sortOrder: idx + 1
        });
      });

      saveDb(db);
      return sendJson(res, 201, { course: formatCourse(db, course) });
    }

    const adminCourseMatch = pathname.match(/^\/api\/admin\/courses\/([^/]+)$/);
    if (method === "PATCH" && adminCourseMatch) {
      const course = db.courses.find((c) => c.id === adminCourseMatch[1]);
      if (!course) return sendJson(res, 404, { error: "Course not found." });
      const body = await parseBody(req);
      ["title", "category", "overview", "duration", "eligibility", "prerequisites", "mode"].forEach((k) => {
        if (body[k] !== undefined) course[k] = String(body[k]).trim();
      });
      if (body.status === "published" || body.status === "unpublished") course.status = body.status;
      if (typeof body.useCustomPricing === "boolean") course.useCustomPricing = body.useCustomPricing;
      if (body.customOriginalPrice !== undefined) course.customOriginalPrice = Number(body.customOriginalPrice);
      if (body.customOfferPrice !== undefined) course.customOfferPrice = Number(body.customOfferPrice);
      if (body.modulesText !== undefined) {
        db.courseModules = db.courseModules.filter((m) => m.courseId !== course.id);
        String(body.modulesText)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((mTitle, idx) => {
            db.courseModules.push({
              id: uid("mod"),
              courseId: course.id,
              title: mTitle,
              summary: "Admin-configured syllabus module",
              sortOrder: idx + 1
            });
          });
      }
      saveDb(db);
      return sendJson(res, 200, { course: formatCourse(db, course) });
    }

    if (method === "POST" && pathname === "/api/admin/learning-resources") {
      const body = await parseBody(req);
      const courseId = String(body.courseId || "");
      const title = String(body.title || "").trim();
      const url = String(body.url || "").trim();
      if (!courseId || !title || !url) {
        return sendJson(res, 400, { error: "Course, resource title, and URL are required." });
      }
      const resItem = {
        id: uid("res"),
        courseId,
        moduleId: body.moduleId || null,
        title,
        resourceType: String(body.resourceType || "guide"),
        url,
        description: String(body.description || "").trim(),
        createdAt: new Date().toISOString()
      };
      db.learningResources.unshift(resItem);
      saveDb(db);
      return sendJson(res, 201, { resource: resItem });
    }

    // 6. Course Enrollments Status Transition + History
    const adminEnrMatch = pathname.match(/^\/api\/admin\/course-enrollments\/([^/]+)\/status$/);
    if (method === "PATCH" && adminEnrMatch) {
      const enr = db.courseEnrollments.find((e) => e.id === adminEnrMatch[1]);
      if (!enr) return sendJson(res, 404, { error: "Enrollment not found." });
      const body = await parseBody(req);
      const nextStatus = String(body.status || "");
      if (!ENROLLMENT_STATUSES.includes(nextStatus)) {
        return sendJson(res, 400, { error: "Invalid enrollment status." });
      }
      const prevStatus = enr.status;
      enr.status = nextStatus;
      enr.updatedAt = new Date().toISOString();
      if (nextStatus === "Completed") {
        enr.progressPct = 100;
        enr.completedAt = enr.completedAt || enr.updatedAt;
      }
      db.enrollmentStatusHistory.push({
        id: uid("esh"),
        enrollmentId: enr.id,
        fromStatus: prevStatus,
        toStatus: nextStatus,
        changedByUserId: currentUser.id,
        note: String(body.note || `Updated to ${nextStatus}`).trim(),
        changedAt: enr.updatedAt
      });
      const course = db.courses.find((c) => c.id === enr.courseId);
      pushNotification(db, {
        userId: enr.userId,
        category: "course",
        title: `Enrollment Update: ${course ? course.title : "Course"}`,
        message: `Your enrollment status is now "${nextStatus}".`,
        linkUrl: "dashboard.html?tab=enrollments"
      });
      saveDb(db);
      return sendJson(res, 200, { enrollment: enrichEnrollment(db, enr) });
    }

    // 7. Certificate Management (Strictly Admin-Authorized Issuance)
    if (method === "POST" && pathname === "/api/admin/certificates") {
      const body = await parseBody(req);
      const enr = db.courseEnrollments.find((e) => e.id === body.enrollmentId);
      if (!enr) return sendJson(res, 404, { error: "Course enrollment not found." });
      if (enr.status !== "Completed") {
        return sendJson(res, 400, { error: "Certificates can only be issued after enrollment is marked Completed." });
      }
      const existing = db.certificates.find((c) => c.enrollmentId === enr.id && c.status === "issued");
      if (existing) return sendJson(res, 200, { certificate: existing });

      const course = db.courses.find((c) => c.id === enr.courseId);
      const code = `SNRS-GX-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const cert = {
        id: uid("cert"),
        certificateCode: code,
        userId: enr.userId,
        courseId: enr.courseId,
        enrollmentId: enr.id,
        issuedByUserId: currentUser.id,
        status: "issued",
        notes: String(body.notes || "Authorized completion certificate approved by S.N.R.S. GENXERAAI administration.").trim(),
        issuedAt: new Date().toISOString()
      };
      db.certificates.push(cert);
      pushNotification(db, {
        userId: enr.userId,
        category: "certificate",
        title: `Certificate Issued: ${course ? course.title : "Course"}`,
        message: `Your authorized certificate (${code}) is now available in your Student Portal.`,
        linkUrl: "dashboard.html?tab=certificates"
      });
      saveDb(db);
      return sendJson(res, 201, { certificate: cert });
    }

    const adminCertMatch = pathname.match(/^\/api\/admin\/certificates\/([^/]+)$/);
    if (method === "PATCH" && adminCertMatch) {
      const cert = db.certificates.find((c) => c.id === adminCertMatch[1]);
      if (!cert) return sendJson(res, 404, { error: "Certificate not found." });
      const body = await parseBody(req);
      if (body.status === "issued" || body.status === "revoked") cert.status = body.status;
      saveDb(db);
      return sendJson(res, 200, { certificate: cert });
    }

    // 8. Admin Notifications
    if (method === "POST" && pathname === "/api/admin/notifications") {
      const body = await parseBody(req);
      const title = String(body.title || "").trim();
      const message = String(body.message || "").trim();
      const targetUserId = String(body.userId || "all");
      if (!title || !message) return sendJson(res, 400, { error: "Title and message are required." });

      const targets =
        targetUserId === "all"
          ? db.users.filter((u) => isStudentUser(u)).map((u) => u.id)
          : [targetUserId];

      targets.forEach((uidTarget) => {
        pushNotification(db, {
          userId: uidTarget,
          category: String(body.category || "system"),
          title,
          message,
          linkUrl: "dashboard.html?tab=notifications"
        });
      });
      saveDb(db);
      return sendJson(res, 201, { sentCount: targets.length });
    }

    // 9. Centralized Pricing Management (Single Source of Truth)
    if (method === "PUT" && pathname === "/api/admin/pricing") {
      const body = await parseBody(req);
      ["internship", "course"].forEach((key) => {
        if (body[key] && typeof body[key] === "object") {
          const src = body[key];
          db.pricingConfig[key] = {
            originalPrice: Math.max(0, Number(src.originalPrice) || db.pricingConfig[key].originalPrice),
            offerPrice: Math.max(0, Number(src.offerPrice) || db.pricingConfig[key].offerPrice),
            offerEnabled: Boolean(src.offerEnabled),
            offerLabel: String(src.offerLabel || "SPECIAL OFFER").trim(),
            offerValidFrom: String(src.offerValidFrom || "").trim(),
            offerValidUntil: String(src.offerValidUntil || "").trim()
          };
        }
      });
      saveDb(db);
      return sendJson(res, 200, { pricingConfig: db.pricingConfig });
    }

    // 10. System Settings & Reset Demo Data
    if (method === "PUT" && pathname === "/api/admin/settings") {
      const body = await parseBody(req);
      db.systemSettings = {
        ...db.systemSettings,
        allowStudentRegistration: Boolean(body.allowStudentRegistration),
        allowExternalCompanyPosts: false, // Permanently locked OFF for S.N.R.S. GENXERAAI
        maintenanceBanner: String(body.maintenanceBanner || "").trim()
      };
      saveDb(db);
      return sendJson(res, 200, { systemSettings: db.systemSettings });
    }

    if (method === "POST" && pathname === "/api/admin/reset-demo") {
      const existingAdmins = db.users.filter((u) => isAdminUser(u));
      const fresh = createSeedDb();
      existingAdmins.forEach((adm) => {
        if (!fresh.users.some((u) => u.email.toLowerCase() === adm.email.toLowerCase())) {
          fresh.users.unshift(adm);
        }
      });
      ensureInitialAdmin(fresh);
      saveDb(fresh);
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { error: "API endpoint not found." });
}

function serveStatic(req, res, urlObj) {
  let relPath = decodeURIComponent(urlObj.pathname);
  if (relPath === "/") relPath = "/index.html";
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(ROOT_DIR, safePath);
  const lowerRel = safePath.replace(/\\/g, "/").toLowerCase();

  const blocked =
    !fullPath.startsWith(ROOT_DIR) ||
    lowerRel.startsWith("/data/") ||
    lowerRel.startsWith("/.git/") ||
    lowerRel.startsWith("/lib/") ||
    lowerRel.startsWith("/bin/") ||
    lowerRel.startsWith("/spring-boot-backend/") ||
    lowerRel === "/server.js" ||
    lowerRel === "/package.json" ||
    lowerRel === "/render.yaml" ||
    lowerRel === "/vercel.json" ||
    lowerRel === "/dockerfile" ||
    lowerRel === "/.dockerignore" ||
    lowerRel === "/.env" ||
    lowerRel.startsWith("/.env.") ||
    lowerRel === "/.gitignore" ||
    lowerRel === "/.env.example" ||
    lowerRel === "/deploy.md";

  if (blocked) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    });
    res.end(content);
  });
}

async function requestHandler(req, res) {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (urlObj.pathname.startsWith("/api/")) {
      await handleApi(req, res, urlObj);
    } else {
      serveStatic(req, res, urlObj);
    }
  } catch (err) {
    sendJson(res, 500, { error: err.message || "Internal server error" });
  }
}

function createAppServer() {
  return http.createServer(requestHandler);
}

if (require.main === module) {
  loadDb();
  const server = createAppServer();
  server.listen(PORT, () => {
    console.log(`S.N.R.S. GENXERAAI portal running at http://localhost:${PORT}`);
  });
}

module.exports = {
  PORT,
  createAppServer,
  requestHandler,
  loadDb,
  saveDb,
  createSeedDb,
  ensureInitialAdmin,
  hashPassword,
  verifyPassword,
  isAdminUser,
  isStudentUser,
  resolvePricing,
  APPLICATION_STATUSES,
  ENROLLMENT_STATUSES
};
