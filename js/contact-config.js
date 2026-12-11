/**
 * Centralized Contact & WhatsApp Configuration for S.N.R.S. GENXERAAI
 * Update numbers or messages here to reflect across all pages and components.
 */
(function (global) {
  const COMPANY_INFO = {
    name: "S.N.R.S. GENXERAAI",
    tagline: "Where Curiosity Meets Clarity",
    website: "www.genxeraai.com"
  };

  const CONTACTS = [
    {
      id: "prasanna_rahul",
      name: "S. Prasanna Rahul",
      role: "Program & Admissions Contact",
      phoneDisplay: "+91 9392643272",
      telHref: "tel:+919392643272",
      waNumber: "919392643272",
      waDirectMessage:
        "Hello S. Prasanna Rahul (S.N.R.S. GENXERAAI), I would like to enquire about your internship programs and technical courses."
    },
    {
      id: "ravi_mahesh_babu",
      name: "Ravi Mahesh Babu",
      role: "Student Support & Coordination",
      phoneDisplay: "+91 9392352608",
      telHref: "tel:+919392352608",
      waNumber: "919392352608",
      waDirectMessage:
        "Hello Ravi Mahesh Babu (S.N.R.S. GENXERAAI), I would like to enquire about your internship programs and technical courses."
    }
  ];

  const PRIMARY_WHATSAPP = {
    number: "919392643272",
    display: "+91 9392643272",
    defaultMessage:
      "Hello S.N.R.S. GENXERAAI! I am interested in your internship programs and technical courses. Please share more details."
  };

  const WHATSAPP_ENQUIRY_OPTIONS = [
    {
      id: "internship_enquiry",
      label: "Internship Enquiry",
      message: "Hello S.N.R.S. GENXERAAI, I would like to know more about your internship programs."
    },
    {
      id: "course_enquiry",
      label: "Course Enquiry",
      message: "Hello S.N.R.S. GENXERAAI, I am interested in your technical courses. Please share the details."
    },
    {
      id: "internship_pricing",
      label: "Internship Pricing",
      message: "Hello, I would like to know more about the internship pricing and current offers."
    },
    {
      id: "course_pricing",
      label: "Course Pricing",
      message: "Hello, I would like to know more about the technical course pricing and current offers."
    },
    {
      id: "general_enquiry",
      label: "General Enquiry",
      message: "Hello S.N.R.S. GENXERAAI, I have a general enquiry."
    }
  ];

  function buildWhatsAppUrl(waNumber, message) {
    const cleanNum = String(waNumber || PRIMARY_WHATSAPP.number).replace(/\D/g, "");
    const base = `https://wa.me/${cleanNum}`;
    if (!message) return base;
    return `${base}?text=${encodeURIComponent(message)}`;
  }

  function formatRupees(val) {
    return "₹" + Number(val || 0).toLocaleString("en-IN");
  }

  function cleanVal(val, fallback = "Not provided") {
    const s = String(val === undefined || val === null ? "" : val).trim();
    return s || fallback;
  }

  function buildInternshipWhatsAppMessage({ student, profile, internship, application }) {
    const prof = profile || {};
    const stu = student || {};
    const pricing = (internship && internship.pricing) || { originalPrice: 3000, finalPrice: 2000 };
    const skills = cleanVal(application && application.skills ? application.skills : prof.skillsCsv);
    const experience = cleanVal(application && application.previousExperience);
    const studentMsg = cleanVal(
      (application && application.additionalMessage) || (application && application.motivationAnswer)
    );

    return [
      "NEW INTERNSHIP APPLICATION",
      "",
      `Company: ${COMPANY_INFO.name}`,
      "",
      "Student Details:",
      `- Full Name: ${cleanVal(stu.fullName)}`,
      `- Email: ${cleanVal(stu.email)}`,
      `- Mobile Number: ${cleanVal(prof.mobile)}`,
      `- College Name: ${cleanVal(prof.college)}`,
      `- Degree: ${cleanVal(prof.degree)}`,
      `- Department: ${cleanVal(prof.department)}`,
      `- Graduation Year: ${cleanVal(prof.graduationYear)}`,
      `- Location: ${cleanVal(prof.location)}`,
      "",
      "Internship Details:",
      `- Internship Program: ${cleanVal(internship && internship.title)}`,
      `- Original Price: ${formatRupees(pricing.originalPrice)}`,
      `- Offer Price: ${formatRupees(pricing.finalPrice)}`,
      "",
      "Additional Information:",
      `- Skills: ${skills}`,
      `- Previous Experience: ${experience}`,
      `- Student Message: ${studentMsg}`,
      "",
      "Submission Type: Internship Application"
    ].join("\n");
  }

  function buildCourseWhatsAppMessage({ student, profile, course, enrollment }) {
    const prof = profile || {};
    const stu = student || {};
    const pricing = (course && course.pricing) || { originalPrice: 20000, finalPrice: 15000 };
    const skillLevel = cleanVal(enrollment && enrollment.skillLevel);
    const learningGoals = cleanVal(enrollment && enrollment.learningObjectiveNote);
    const studentMsg = cleanVal(enrollment && enrollment.additionalMessage);

    return [
      "NEW COURSE ENROLLMENT REQUEST",
      "",
      `Company: ${COMPANY_INFO.name}`,
      "",
      "Student Details:",
      `- Full Name: ${cleanVal(stu.fullName)}`,
      `- Email: ${cleanVal(stu.email)}`,
      `- Mobile Number: ${cleanVal(prof.mobile)}`,
      `- College Name: ${cleanVal(prof.college)}`,
      `- Degree: ${cleanVal(prof.degree)}`,
      `- Department: ${cleanVal(prof.department)}`,
      `- Graduation Year: ${cleanVal(prof.graduationYear)}`,
      `- Location: ${cleanVal(prof.location)}`,
      "",
      "Course Details:",
      `- Selected Course: ${cleanVal(course && course.title)}`,
      `- Original Price: ${formatRupees(pricing.originalPrice)}`,
      `- Offer Price: ${formatRupees(pricing.finalPrice)}`,
      "",
      "Additional Information:",
      `- Current Skill Level: ${skillLevel}`,
      `- Learning Goals: ${learningGoals}`,
      `- Student Message: ${studentMsg}`,
      "",
      "Submission Type: Course Enrollment Request"
    ].join("\n");
  }

  function buildGeneralEnquiryWhatsAppMessage({ name, mobile, email, enquiryType, subject, message }) {
    return [
      "NEW GENERAL ENQUIRY",
      "",
      `Company: ${COMPANY_INFO.name}`,
      "",
      `- Name: ${cleanVal(name)}`,
      `- Mobile Number: ${cleanVal(mobile)}`,
      `- Email: ${cleanVal(email)}`,
      `- Enquiry Type: ${cleanVal(enquiryType)}`,
      `- Subject: ${cleanVal(subject)}`,
      `- Message: ${cleanVal(message)}`
    ].join("\n");
  }

  global.GenXContactConfig = {
    COMPANY_INFO,
    CONTACTS,
    PRIMARY_WHATSAPP,
    WHATSAPP_ENQUIRY_OPTIONS,
    buildWhatsAppUrl,
    buildInternshipWhatsAppMessage,
    buildCourseWhatsAppMessage,
    buildGeneralEnquiryWhatsAppMessage
  };
})(window);

