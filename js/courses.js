(async function () {
  GenXUI.renderNavbar("courses");
  GenXUI.renderFooter();
  GenXContact.WhatsAppChatWidget.init();
  GenXContact.ContactDetails.renderEnquiryStrip("courses-enquiry-section", {
    title: "Technical Course Enquiry",
    subtitle: "Have questions about course syllabus, schedules, or enrollment? Contact our team.",
    waMessage: window.GenXContactConfig.WHATSAPP_ENQUIRY_OPTIONS[1].message
  });

  const grid = document.getElementById("courses-grid");
  const searchEl = document.getElementById("course-search");
  const catEl = document.getElementById("course-category-filter");

  const backdrop = document.getElementById("course-modal-backdrop");
  const modalTitle = document.getElementById("course-modal-title");
  const modalBadge = document.getElementById("course-modal-badge");
  const modalBody = document.getElementById("course-modal-body");
  const modalClose = document.getElementById("course-modal-close");

  let courses = [];
  let enrollments = [];
  let currentUser = null;

  function closeModal() {
    backdrop.classList.remove("open");
  }

  modalClose.addEventListener("click", closeModal);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  async function loadData() {
    grid.innerHTML = `<div class="card"><p class="muted mb-0">Loading technical courses...</p></div>`;
    const me = await GenXAPI.fetchMe();
    currentUser = me ? me.user : null;
    GenXUI.renderNavbar("courses");

    const res = await GenXAPI.getCourses();
    courses = res.courses || [];

    if (GenXAPI.isStudent(currentUser)) {
      const dash = await GenXAPI.getStudentDashboard();
      enrollments = dash.enrollments || [];
    } else {
      enrollments = [];
    }
    renderCourses();
  }

  function renderCourses() {
    const query = searchEl.value.trim().toLowerCase();
    const cat = catEl.value;

    const filtered = courses.filter((c) => {
      const matchesQuery =
        !query ||
        c.title.toLowerCase().includes(query) ||
        c.overview.toLowerCase().includes(query) ||
        (c.topicsCovered || []).join(" ").toLowerCase().includes(query);
      const matchesCat = cat === "all" || c.category === cat;
      return matchesQuery && matchesCat;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="card" style="grid-column: 1 / -1;"><p class="muted mb-0">No courses match your filters.</p></div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((c) => {
        const enr = enrollments.find((e) => e.courseId === c.id);
        let actionHtml = `<button type="button" class="btn btn-primary btn-sm" data-enroll-id="${c.id}">Enroll Now</button>`;
        if (enr) {
          actionHtml = `
            ${GenXUI.formatStatusBadge(enr.status)}
            <a href="dashboard.html?tab=enrollments" class="btn btn-secondary btn-sm">Track</a>
          `;
        } else if (GenXAPI.isAdmin(currentUser)) {
          actionHtml = `<a href="admin.html?tab=courses" class="btn btn-secondary btn-sm">Manage</a>`;
        }

        return `
          <article class="card card-hover" style="display: flex; flex-direction: column; justify-content: space-between;">
            <div>
              <div class="flex-between">
                <span class="badge badge-success">${GenXUI.escapeHtml(c.category)}</span>
                <span class="badge badge-neutral">${c.modules.length} Modules</span>
              </div>
              <h2 class="mt-2 mb-1" style="font-size: 1.18rem;">${GenXUI.escapeHtml(c.title)}</h2>
              <p class="muted text-sm">${GenXUI.escapeHtml(c.overview)}</p>
              <div class="text-xs subtle mt-2" style="display: grid; gap: 3px;">
                <span><strong>Duration:</strong> ${GenXUI.escapeHtml(c.duration)}</span>
                <span><strong>Mode:</strong> ${GenXUI.escapeHtml(c.mode)}</span>
              </div>
              <div class="mt-2">
                <span class="text-xs" style="font-weight: 600; color: var(--navy);">Syllabus Preview:</span>
                <ul class="text-xs muted" style="padding-left: 16px; margin: 4px 0 0;">
                  ${c.modules.slice(0, 3).map((m) => `<li>${GenXUI.escapeHtml(m.title)}</li>`).join("")}
                </ul>
              </div>
            </div>

            <div>
              ${GenXUI.renderPricingBlock(c.pricing)}
              <div class="flex-between mt-3" style="padding-top: 12px; border-top: 1px solid var(--border);">
                <a href="course-details.html?id=${encodeURIComponent(c.id)}" class="btn btn-ghost btn-sm">View Course Details</a>
                <div class="flex-wrap">${actionHtml}</div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function openEnrollModal(courseId) {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return;

    if (!currentUser) {
      window.location.href = GenXUI.buildAuthRedirectUrl("courses.html", "enroll", course.id);
      return;
    }
    if (!GenXAPI.isStudent(currentUser)) {
      GenXUI.showToast("Only student accounts can submit course enrollments.");
      return;
    }

    const existing = enrollments.find((e) => e.courseId === course.id);
    if (existing) {
      GenXUI.showToast("You already have an enrollment record for this course.");
      return;
    }

    modalTitle.textContent = `Enroll: ${course.title}`;
    modalBadge.textContent = "Course Enrollment Request";
    modalBody.innerHTML = `
      <div class="banner">
        <span class="text-sm">
          Submitting enrollment with your single account: <strong>${GenXUI.escapeHtml(currentUser.fullName)}</strong> (${GenXUI.escapeHtml(currentUser.email)}).
        </span>
      </div>
      ${GenXUI.renderPricingBlock(course.pricing)}
      <p class="text-xs subtle mt-2">
        Note: Online payment is not enabled at this stage. Your enrollment request will be reviewed by S.N.R.S. GENXERAAI administration.
      </p>
      <form id="course-enroll-form" class="mt-3">
        <div class="form-group">
          <label class="form-label" for="enr-level">Current Skill Level (Optional)</label>
          <select id="enr-level" class="select">
            <option value="">Select skill level (optional)</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="enr-goal">Learning Goals *</label>
          <textarea id="enr-goal" class="textarea" rows="3" required placeholder="Share what you hope to build or learn in this course..."></textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="enr-msg">Additional Message (Optional)</label>
          <input id="enr-msg" type="text" class="input" placeholder="Any preferred batch timing or question (optional)" />
        </div>
        <div class="form-group">
          <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer;" class="text-xs muted">
            <input id="enr-consent" type="checkbox" required style="margin-top:2px;" />
            <span>I consent to share my submitted enrollment details with S.N.R.S. GENXERAAI via WhatsApp (+91 9392643272).</span>
          </label>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Submit Enrollment Request</button>
      </form>
    `;
    backdrop.classList.add("open");

    document.getElementById("course-enroll-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await GenXAPI.submitCourseEnrollment({
          courseId: course.id,
          skillLevel: document.getElementById("enr-level").value,
          learningObjectiveNote: document.getElementById("enr-goal").value.trim(),
          additionalMessage: document.getElementById("enr-msg").value.trim()
        });
        await loadData();
        const waMsg = window.GenXContactConfig.buildCourseWhatsAppMessage({
          student: res.enrollment.student,
          profile: res.enrollment.studentProfile,
          course: res.enrollment.course,
          enrollment: res.enrollment
        });
        modalTitle.textContent = "Course Enrollment Saved";
        modalBadge.textContent = "Enrollment Submitted";
        modalBody.innerHTML = GenXContact.renderWhatsAppHandoffHtml({
          heading: "Enrollment Request Saved!",
          statusText: `${course.title} (Status: ${res.enrollment.status})`,
          messageText: waMsg,
          dashboardHref: "dashboard.html?tab=enrollments",
          dashboardLabel: "Track in Dashboard"
        });
        GenXContact.bindWhatsAppHandoffActions(modalBody, waMsg, true);
        GenXUI.showToast(`Enrollment request saved for ${course.title}!`);
      } catch (err) {
        GenXUI.showToast(err.message);
      }
    });
  }

  grid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-enroll-id]");
    if (btn) openEnrollModal(btn.getAttribute("data-enroll-id"));
  });

  searchEl.addEventListener("input", renderCourses);
  catEl.addEventListener("change", renderCourses);

  await loadData();

  const params = new URLSearchParams(window.location.search);
  if (params.get("action") === "enroll" && params.get("id")) {
    openEnrollModal(params.get("id"));
  }
})();
