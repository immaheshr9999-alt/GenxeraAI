(async function () {
  GenXUI.renderNavbar("admin");
  GenXUI.renderFooter();

  const root = document.getElementById("admin-root");
  const backdrop = document.getElementById("admin-modal-backdrop");
  const modalTitle = document.getElementById("admin-modal-title");
  const modalBadge = document.getElementById("admin-modal-badge");
  const modalBody = document.getElementById("admin-modal-body");
  const modalClose = document.getElementById("admin-modal-close");

  const params = new URLSearchParams(window.location.search);
  let activeTab = params.get("tab") || "overview";
  let adminData = null;

  function closeModal() {
    backdrop.classList.remove("open");
  }

  modalClose.addEventListener("click", closeModal);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  function renderAccessDenied(user) {
    root.innerHTML = `
      <div class="section" style="max-width: 560px; margin: 0 auto;">
        <div class="card">
          <span class="badge badge-danger">Authorized Administrators Only</span>
          <h1 class="section-title mt-2">S.N.R.S. GENXERAAI Centralized Admin Portal</h1>
          <p class="muted text-sm mt-1">
            ${user
        ? `Signed in as <strong>${GenXUI.escapeHtml(user.fullName)}</strong> (${GenXUI.escapeHtml(user.role)}). Administrator privileges are required.`
        : "Sign in as an authorized S.N.R.S. GENXERAAI administrator to manage students, internships, courses, pricing, and certificates."
      }
          </p>
          <div class="flex-wrap mt-3">
            ${user ? `<a href="dashboard.html" class="btn btn-secondary">Back to Student Dashboard</a>` : `<a href="admin-login.html" class="btn btn-navy">Go to Administrator Login</a>`}
          </div>
        </div>
      </div>
    `;
  }

  async function openStudentModal(userId, startInEdit = false) {
    try {
      const detail = await GenXAPI.getAdminStudentDetail(userId);
      const { student, profile, completeness, applications, enrollments, certificates } = detail;
      const prof = profile || {};

      modalTitle.textContent = student.fullName;
      modalBadge.textContent = `Student Record • ${completeness}% Complete`;
      modalBadge.className = "badge badge-primary";

      modalBody.innerHTML = `
        <div class="card mb-3" style="background: var(--bg); padding: 14px;">
          <div class="flex-between">
            <div>
              <strong>${GenXUI.escapeHtml(student.email)}</strong>
              <span class="text-xs subtle"> • ${GenXUI.escapeHtml(prof.mobile || "No mobile")}</span>
            </div>
            <span class="badge ${student.isActive ? "badge-success" : "badge-danger"}">${student.isActive ? "Active" : "Deactivated"}</span>
          </div>
          <p class="text-xs muted mt-2 mb-1">
            ${GenXUI.escapeHtml(prof.degree || "")} ${GenXUI.escapeHtml(prof.department || "")} • ${GenXUI.escapeHtml(prof.college || "")} (${GenXUI.escapeHtml(prof.graduationYear || "")}) • ${GenXUI.escapeHtml(prof.location || "")}
          </p>
          <p class="text-xs muted mb-0"><strong>Skills:</strong> ${GenXUI.escapeHtml(prof.skillsCsv || "—")}</p>
        </div>

        <details ${startInEdit ? "open" : ""} class="mb-3">
          <summary style="font-weight: 600; cursor: pointer; color: var(--primary);" class="text-sm">Edit Authorized Student Profile</summary>
          <form id="admin-edit-student-form" class="mt-2 card" style="padding: 14px;">
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label">Full Name</label>
                <input id="aes-name" class="input" value="${GenXUI.escapeHtml(student.fullName)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Mobile</label>
                <input id="aes-mobile" class="input" value="${GenXUI.escapeHtml(prof.mobile || "")}" />
              </div>
              <div class="form-group">
                <label class="form-label">College / University</label>
                <input id="aes-college" class="input" value="${GenXUI.escapeHtml(prof.college || "")}" />
              </div>
              <div class="form-group">
                <label class="form-label">Location</label>
                <input id="aes-location" class="input" value="${GenXUI.escapeHtml(prof.location || "")}" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Save Student Profile</button>
          </form>
        </details>

        <h3 class="text-sm mb-2">Internship Applications (${applications.length})</h3>
        ${applications.length
          ? `<div style="display: grid; gap: 6px; margin-bottom: 14px;">
                ${applications.map((a) => `
                  <div class="flex-between" style="padding: 8px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm);">
                    <span class="text-sm"><strong>${GenXUI.escapeHtml(a.internship ? a.internship.title : a.internshipId)}</strong></span>
                    ${GenXUI.formatStatusBadge(a.status)}
                  </div>
                `).join("")}
              </div>`
          : `<p class="text-xs muted">No internship applications.</p>`
        }

        <h3 class="text-sm mb-2">Course Enrollments (${enrollments.length})</h3>
        ${enrollments.length
          ? `<div style="display: grid; gap: 6px; margin-bottom: 14px;">
                ${enrollments.map((e) => `
                  <div class="flex-between" style="padding: 8px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm);">
                    <span class="text-sm"><strong>${GenXUI.escapeHtml(e.course ? e.course.title : e.courseId)}</strong> (${e.progressPct}%)</span>
                    ${GenXUI.formatStatusBadge(e.status)}
                  </div>
                `).join("")}
              </div>`
          : `<p class="text-xs muted">No course enrollments.</p>`
        }

        <h3 class="text-sm mb-2">Certificates (${certificates.length})</h3>
        <div class="flex-wrap">
          ${certificates.length ? certificates.map((c) => `<span class="badge badge-success">${GenXUI.escapeHtml(c.certificateCode)}</span>`).join("") : `<span class="text-xs muted">None</span>`}
        </div>
      `;
      backdrop.classList.add("open");

      const editForm = document.getElementById("admin-edit-student-form");
      if (editForm) {
        editForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          await GenXAPI.updateAdminStudent(student.id, {
            fullName: document.getElementById("aes-name").value.trim(),
            profile: {
              mobile: document.getElementById("aes-mobile").value.trim(),
              college: document.getElementById("aes-college").value.trim(),
              location: document.getElementById("aes-location").value.trim()
            }
          });
          closeModal();
          await loadAndRender();
          GenXUI.showToast("Student profile updated by admin.");
        });
      }
    } catch (err) {
      GenXUI.showToast(err.message);
    }
  }

  function openEditInternshipModal(roleId) {
    const role = adminData.internships.find((i) => i.id === roleId);
    if (!role) return;

    modalTitle.textContent = `Edit Internship: ${role.title}`;
    modalBadge.textContent = "Internship Configuration";
    modalBadge.className = "badge badge-purple";

    modalBody.innerHTML = `
      <form id="edit-intern-form">
        <div class="grid grid-2">
          <div class="form-group">
            <label class="form-label">Title</label>
            <input id="ei-title" class="input" required value="${GenXUI.escapeHtml(role.title)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Category</label>
            <input id="ei-cat" class="input" required value="${GenXUI.escapeHtml(role.category)}" />
          </div>
        </div>
        <div class="grid grid-3">
          <div class="form-group">
            <label class="form-label">Duration</label>
            <input id="ei-dur" class="input" value="${GenXUI.escapeHtml(role.duration)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Mode</label>
            <input id="ei-mode" class="input" value="${GenXUI.escapeHtml(role.mode)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Deadline</label>
            <input id="ei-deadline" type="date" class="input" value="${GenXUI.escapeHtml(role.applyDeadline)}" />
          </div>
        </div>
        <div class="grid grid-2">
          <div class="form-group">
            <label class="form-label">Eligibility</label>
            <input id="ei-elig" class="input" value="${GenXUI.escapeHtml(role.eligibility)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Availability</label>
            <select id="ei-avail" class="select">
              <option value="Applications Open" ${role.availabilityStatus === "Applications Open" ? "selected" : ""}>Applications Open</option>
              <option value="Applications Closed" ${role.availabilityStatus === "Applications Closed" ? "selected" : ""}>Applications Closed</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Short Description</label>
          <textarea id="ei-desc" class="textarea" rows="2">${GenXUI.escapeHtml(role.shortDescription)}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Technologies Covered (Comma-separated)</label>
          <input id="ei-tech" class="input" value="${GenXUI.escapeHtml((role.technologiesCovered || []).join(", "))}" />
        </div>
        <div class="card mb-3" style="background: var(--bg); padding: 12px;">
          <label style="display:flex; align-items:center; gap:8px; cursor:pointer;" class="text-sm mb-2">
            <input id="ei-custom-price" type="checkbox" ${role.useCustomPricing ? "checked" : ""} />
            <span>Override centralized internship pricing for this program</span>
          </label>
          <div class="grid grid-2">
            <div>
              <label class="form-label">Custom Original (₹)</label>
              <input id="ei-orig" type="number" class="input" value="${role.customOriginalPrice || 3000}" />
            </div>
            <div>
              <label class="form-label">Custom Offer (₹)</label>
              <input id="ei-offer" type="number" class="input" value="${role.customOfferPrice || 2000}" />
            </div>
          </div>
        </div>
        <button type="submit" class="btn btn-primary">Save Internship Changes</button>
      </form>
    `;
    backdrop.classList.add("open");

    document.getElementById("edit-intern-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await GenXAPI.updateAdminInternship(role.id, {
        title: document.getElementById("ei-title").value.trim(),
        category: document.getElementById("ei-cat").value.trim(),
        duration: document.getElementById("ei-dur").value.trim(),
        mode: document.getElementById("ei-mode").value.trim(),
        applyDeadline: document.getElementById("ei-deadline").value,
        eligibility: document.getElementById("ei-elig").value.trim(),
        availabilityStatus: document.getElementById("ei-avail").value,
        shortDescription: document.getElementById("ei-desc").value.trim(),
        technologiesCovered: document.getElementById("ei-tech").value.trim(),
        useCustomPricing: document.getElementById("ei-custom-price").checked,
        customOriginalPrice: Number(document.getElementById("ei-orig").value),
        customOfferPrice: Number(document.getElementById("ei-offer").value)
      });
      closeModal();
      await loadAndRender();
      GenXUI.showToast("Internship updated.");
    });
  }

  function openEditCourseModal(courseId) {
    const c = adminData.courses.find((x) => x.id === courseId);
    if (!c) return;

    modalTitle.textContent = `Edit Course: ${c.title}`;
    modalBadge.textContent = "Course Configuration";
    modalBadge.className = "badge badge-success";

    modalBody.innerHTML = `
      <form id="edit-course-form">
        <div class="grid grid-2">
          <div class="form-group">
            <label class="form-label">Course Title</label>
            <input id="ec-title" class="input" required value="${GenXUI.escapeHtml(c.title)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Category</label>
            <input id="ec-cat" class="input" required value="${GenXUI.escapeHtml(c.category)}" />
          </div>
        </div>
        <div class="grid grid-3">
          <div class="form-group">
            <label class="form-label">Duration</label>
            <input id="ec-dur" class="input" value="${GenXUI.escapeHtml(c.duration)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Mode</label>
            <input id="ec-mode" class="input" value="${GenXUI.escapeHtml(c.mode)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Prerequisites</label>
            <input id="ec-pre" class="input" value="${GenXUI.escapeHtml(c.prerequisites)}" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Eligibility</label>
          <input id="ec-elig" class="input" value="${GenXUI.escapeHtml(c.eligibility)}" />
        </div>
        <div class="form-group">
          <label class="form-label">Overview</label>
          <textarea id="ec-over" class="textarea" rows="2">${GenXUI.escapeHtml(c.overview)}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Syllabus Modules (Comma-separated)</label>
          <input id="ec-mods" class="input" value="${GenXUI.escapeHtml(c.modules.map((m) => m.title).join(", "))}" />
        </div>
        <div class="card mb-3" style="background: var(--bg); padding: 12px;">
          <label style="display:flex; align-items:center; gap:8px; cursor:pointer;" class="text-sm mb-2">
            <input id="ec-custom-price" type="checkbox" ${c.useCustomPricing ? "checked" : ""} />
            <span>Override centralized course pricing for this course</span>
          </label>
          <div class="grid grid-2">
            <div>
              <label class="form-label">Custom Original (₹)</label>
              <input id="ec-orig" type="number" class="input" value="${c.customOriginalPrice || 20000}" />
            </div>
            <div>
              <label class="form-label">Custom Offer (₹)</label>
              <input id="ec-offer" type="number" class="input" value="${c.customOfferPrice || 15000}" />
            </div>
          </div>
        </div>
        <button type="submit" class="btn btn-primary">Save Course Changes</button>
      </form>
    `;
    backdrop.classList.add("open");

    document.getElementById("edit-course-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await GenXAPI.updateAdminCourse(c.id, {
        title: document.getElementById("ec-title").value.trim(),
        category: document.getElementById("ec-cat").value.trim(),
        duration: document.getElementById("ec-dur").value.trim(),
        mode: document.getElementById("ec-mode").value.trim(),
        prerequisites: document.getElementById("ec-pre").value.trim(),
        eligibility: document.getElementById("ec-elig").value.trim(),
        overview: document.getElementById("ec-over").value.trim(),
        modulesText: document.getElementById("ec-mods").value.trim(),
        useCustomPricing: document.getElementById("ec-custom-price").checked,
        customOriginalPrice: Number(document.getElementById("ec-orig").value),
        customOfferPrice: Number(document.getElementById("ec-offer").value)
      });
      closeModal();
      await loadAndRender();
      GenXUI.showToast("Course & syllabus updated.");
    });
  }

  function renderOverview() {
    const { kpis } = adminData;
    return `
      <div class="grid grid-4">
        <div class="card"><span class="text-xs subtle">Total Students</span><div style="font-size: 1.7rem; font-weight: 800;">${kpis.totalStudents}</div></div>
        <div class="card"><span class="text-xs subtle">Total Internships</span><div style="font-size: 1.7rem; font-weight: 800; color: var(--purple);">${kpis.totalInternships}</div></div>
        <div class="card"><span class="text-xs subtle">Total Courses</span><div style="font-size: 1.7rem; font-weight: 800; color: var(--success);">${kpis.totalCourses}</div></div>
        <div class="card"><span class="text-xs subtle">Certificates Issued</span><div style="font-size: 1.7rem; font-weight: 800; color: var(--navy);">${kpis.issuedCertificates}</div></div>
      </div>

      <div class="grid grid-4 mt-3">
        <div class="card"><span class="text-xs subtle">Total Internship Apps</span><div style="font-size: 1.55rem; font-weight: 700;">${kpis.totalApplications}</div></div>
        <div class="card"><span class="text-xs subtle">Pending Applications</span><div style="font-size: 1.55rem; font-weight: 700; color: var(--warning);">${kpis.pendingApplications}</div></div>
        <div class="card"><span class="text-xs subtle">Total Course Enrollments</span><div style="font-size: 1.55rem; font-weight: 700;">${kpis.totalEnrollments}</div></div>
        <div class="card"><span class="text-xs subtle">Pending Enrollments</span><div style="font-size: 1.55rem; font-weight: 700; color: var(--warning);">${kpis.pendingEnrollments}</div></div>
      </div>

      <div class="grid grid-2 mt-3">
        <div class="card">
          <h2 class="section-title" style="font-size: 1.1rem;">Quick Management Actions</h2>
          <div class="flex-wrap mt-2">
            <button type="button" class="btn btn-primary btn-sm" data-switch-tab="applications">Review Applications (${kpis.pendingApplications})</button>
            <button type="button" class="btn btn-secondary btn-sm" data-switch-tab="enrollments">Review Enrollments (${kpis.pendingEnrollments})</button>
            <button type="button" class="btn btn-secondary btn-sm" data-switch-tab="settings">Pricing Management</button>
          </div>
        </div>
        <div class="card">
          <h2 class="section-title" style="font-size: 1.1rem;">Add Offerings</h2>
          <div class="flex-wrap mt-2">
            <button type="button" class="btn btn-secondary btn-sm" data-switch-tab="add-internship">+ Add Internship</button>
            <button type="button" class="btn btn-secondary btn-sm" data-switch-tab="add-course">+ Add Course</button>
            <button type="button" class="btn btn-ghost btn-sm" data-switch-tab="students">Inspect Students</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderManageInternships() {
    const { internships } = adminData;
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">Manage Internships</h2>
          <p class="section-subtitle">Official S.N.R.S. GENXERAAI internship programs (external company posting disabled).</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-switch-tab="add-internship">+ Add Internship</button>
      </div>
      <div class="table-wrap">
        <table class="gx-table">
          <thead>
            <tr>
              <th>Internship Program</th>
              <th>Duration / Mode</th>
              <th>Pricing</th>
              <th>Apps</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${internships
        .map(
          (i) => `
                <tr>
                  <td>
                    <strong>${GenXUI.escapeHtml(i.title)}</strong>
                    <div class="text-xs subtle">${GenXUI.escapeHtml(i.category)} • Due ${GenXUI.escapeHtml(i.applyDeadline)}</div>
                  </td>
                  <td class="text-xs">${GenXUI.escapeHtml(i.duration)}<div>${GenXUI.escapeHtml(i.mode)}</div></td>
                  <td class="text-xs">
                    <span style="text-decoration:line-through;">${GenXUI.formatInr(i.pricing.originalPrice)}</span>
                    <strong>${GenXUI.formatInr(i.pricing.finalPrice)}</strong>
                  </td>
                  <td><span class="badge badge-neutral">${i.applicationCount}</span></td>
                  <td>${GenXUI.formatStatusBadge(i.status)}</td>
                  <td>
                    <div class="flex-wrap">
                      <button type="button" class="btn btn-secondary btn-sm" data-edit-intern="${i.id}">Edit</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-toggle-intern="${i.id}" data-next-status="${i.status === "published" ? "unpublished" : "published"}">
                        ${i.status === "published" ? "Unpublish" : "Publish"}
                      </button>
                      <button type="button" class="btn btn-ghost btn-sm" style="color: var(--danger);" data-delete-intern="${i.id}" data-intern-title="${GenXUI.escapeHtml(i.title)}">Delete</button>
                    </div>
                  </td>
                </tr>
              `
        )
        .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderAddInternship() {
    const p = adminData.pricingConfig.internship;
    return `
      <div class="card" style="max-width: 720px;">
        <h2 class="section-title">Add Internship Program</h2>
        <p class="section-subtitle">Publish a new official S.N.R.S. GENXERAAI internship. Uses centralized pricing (${GenXUI.formatInr(p.offerPrice)}) unless overridden.</p>
        <form id="add-internship-form" class="mt-3">
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label">Internship Title *</label>
              <input id="ai-title" class="input" required placeholder="e.g., Robotics & ROS2" />
            </div>
            <div class="form-group">
              <label class="form-label">Technology Category *</label>
              <input id="ai-cat" class="input" required value="Artificial Intelligence" />
            </div>
          </div>
          <div class="grid grid-3">
            <div class="form-group">
              <label class="form-label">Duration</label>
              <input id="ai-dur" class="input" value="Admin Configurable (8–12 Weeks)" />
            </div>
            <div class="form-group">
              <label class="form-label">Mode</label>
              <input id="ai-mode" class="input" value="Remote / Hybrid" />
            </div>
            <div class="form-group">
              <label class="form-label">Application Deadline</label>
              <input id="ai-deadline" type="date" class="input" value="2027-03-31" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Eligibility</label>
            <input id="ai-elig" class="input" value="B.E. / B.Tech / B.Sc / MCA students & graduates" />
          </div>
          <div class="form-group">
            <label class="form-label">Short Description *</label>
            <textarea id="ai-desc" class="textarea" rows="3" required></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Technologies Covered (Comma-separated)</label>
            <input id="ai-tech" class="input" placeholder="Python, Docker, REST APIs" />
          </div>
          <button type="submit" class="btn btn-primary">Publish Internship Program</button>
        </form>
      </div>
    `;
  }

  function renderApplications() {
    const { applications } = adminData;
    const statuses = ["Applied", "Under Review", "Shortlisted", "Selected", "Rejected"];
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">Internship Applications</h2>
          <p class="section-subtitle">Search students, filter by stage, add internal notes, and update application status.</p>
        </div>
        <div class="flex-wrap">
          <input id="admin-app-search" type="search" class="input" style="width: 210px;" placeholder="Search student or role..." />
          <select id="admin-app-filter" class="select" style="width: auto;">
            <option value="all">All Statuses</option>
            ${statuses.map((s) => `<option value="${s}">${s}</option>`).join("")}
          </select>
        </div>
      </div>

      <div id="admin-apps-list" style="display: grid; gap: 12px;">
        ${applications
        .map(
          (a) => `
            <div class="card" data-app-card data-app-status="${GenXUI.escapeHtml(a.status)}" data-app-search="${GenXUI.escapeHtml(((a.student ? a.student.fullName + " " + a.student.email : "") + " " + (a.internship ? a.internship.title : "")).toLowerCase())}">
              <div class="flex-between">
                <div>
                  <strong>${GenXUI.escapeHtml(a.student ? a.student.fullName : a.userId)}</strong>
                  <span class="text-xs subtle">(${GenXUI.escapeHtml(a.student ? a.student.email : "")} • ${GenXUI.escapeHtml((a.studentProfile && a.studentProfile.mobile) || "")})</span>
                  <div class="text-sm mt-1">Program: <strong>${GenXUI.escapeHtml(a.internship ? a.internship.title : a.internshipId)}</strong> • <span class="text-xs subtle">Submitted ${new Date(a.appliedAt).toLocaleString()}</span></div>
                </div>
                ${GenXUI.formatStatusBadge(a.status)}
              </div>
              <div class="text-xs muted mt-2 mb-2" style="display:grid; gap:3px;">
                <div><strong>Skills:</strong> ${GenXUI.escapeHtml(a.skills || (a.studentProfile && a.studentProfile.skillsCsv) || "Not provided")} • <strong>Experience:</strong> ${GenXUI.escapeHtml(a.previousExperience || "Not provided")}</div>
                <div><strong>Statement:</strong> "${GenXUI.escapeHtml(a.motivationAnswer)}" • <strong>Availability:</strong> ${GenXUI.escapeHtml(a.availabilityNote)}</div>
                ${a.additionalMessage ? `<div><strong>Student Message:</strong> ${GenXUI.escapeHtml(a.additionalMessage)}</div>` : ""}
              </div>
              <div class="grid grid-2" style="gap: 10px; align-items: end; padding-top: 10px; border-top: 1px solid var(--border);">
                <div class="flex-wrap">
                  <select class="select" style="width: auto;" data-app-status-select="${a.id}">
                    ${statuses.map((st) => `<option value="${st}" ${a.status === st ? "selected" : ""}>${st}</option>`).join("")}
                  </select>
                  <input type="text" class="input" style="flex: 1; min-width: 160px;" data-app-note-input="${a.id}" value="${GenXUI.escapeHtml(a.internalNotes || "")}" placeholder="Internal reviewer note..." />
                  <button type="button" class="btn btn-primary btn-sm" data-save-app-status="${a.id}">Save</button>
                </div>
                <div class="flex-wrap" style="justify-content: flex-end;">
                  <button type="button" class="btn btn-secondary btn-sm" data-inspect-student="${a.userId}">Student Profile & History</button>
                </div>
              </div>
            </div>
          `
        )
        .join("")}
      </div>
    `;
  }

  function renderManageCourses() {
    const { courses } = adminData;
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">Manage Courses</h2>
          <p class="section-subtitle">Edit course info, syllabus modules, pricing, and learning resources.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-switch-tab="add-course">+ Add Course</button>
      </div>

      <div class="table-wrap mb-3">
        <table class="gx-table">
          <thead>
            <tr>
              <th>Course Title</th>
              <th>Pricing</th>
              <th>Modules & Resources</th>
              <th>Enrollments</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${courses
        .map(
          (c) => `
                <tr>
                  <td><strong>${GenXUI.escapeHtml(c.title)}</strong><div class="text-xs subtle">${GenXUI.escapeHtml(c.category)}</div></td>
                  <td class="text-xs">
                    <span style="text-decoration:line-through;">${GenXUI.formatInr(c.pricing.originalPrice)}</span>
                    <strong>${GenXUI.formatInr(c.pricing.finalPrice)}</strong>
                  </td>
                  <td>${c.modules.length} modules • ${c.resources.length} resources</td>
                  <td><span class="badge badge-neutral">${c.enrollmentCount}</span></td>
                  <td>${GenXUI.formatStatusBadge(c.status)}</td>
                  <td>
                    <div class="flex-wrap">
                      <button type="button" class="btn btn-secondary btn-sm" data-edit-course="${c.id}">Edit</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-toggle-course="${c.id}" data-next-status="${c.status === "published" ? "unpublished" : "published"}">
                        ${c.status === "published" ? "Unpublish" : "Publish"}
                      </button>
                    </div>
                  </td>
                </tr>
              `
        )
        .join("")}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3 class="text-sm mb-2">Attach Learning Resource to a Course</h3>
        <form id="add-resource-form" class="grid grid-2">
          <div class="form-group mb-0">
            <label class="form-label">Course</label>
            <select id="res-course" class="select">
              ${courses.map((c) => `<option value="${c.id}">${GenXUI.escapeHtml(c.title)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group mb-0">
            <label class="form-label">Type</label>
            <select id="res-type" class="select">
              <option value="guide">Study Guide</option>
              <option value="lab">Lab Reference</option>
              <option value="exercise">Practice Exercise</option>
              <option value="video">Recorded Session</option>
            </select>
          </div>
          <div class="form-group mb-0">
            <label class="form-label">Resource Title *</label>
            <input id="res-title" class="input" required placeholder="e.g., Java Streams Practice Sheet" />
          </div>
          <div class="form-group mb-0">
            <label class="form-label">URL *</label>
            <input id="res-url" type="url" class="input" required placeholder="https://www.genxeraai.com/..." />
          </div>
          <div class="form-group mb-0" style="grid-column: 1 / -1;">
            <label class="form-label">Description</label>
            <input id="res-desc" class="input" placeholder="Short note for enrolled students" />
          </div>
          <div><button type="submit" class="btn btn-primary btn-sm">Attach Learning Resource</button></div>
        </form>
      </div>
    `;
  }

  function renderAddCourse() {
    const p = adminData.pricingConfig.course;
    return `
      <div class="card" style="max-width: 720px;">
        <h2 class="section-title">Add Technical Course</h2>
        <p class="section-subtitle">Create a new course. Inherits centralized course pricing (${GenXUI.formatInr(p.offerPrice)}) unless overridden.</p>
        <form id="add-course-form" class="mt-3">
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label">Course Title *</label>
              <input id="ac-title" class="input" required placeholder="e.g., Cloud & DevOps Foundations" />
            </div>
            <div class="form-group">
              <label class="form-label">Category</label>
              <input id="ac-cat" class="input" value="Programming & Software Engineering" />
            </div>
          </div>
          <div class="grid grid-3">
            <div class="form-group">
              <label class="form-label">Duration</label>
              <input id="ac-dur" class="input" value="Admin Configured Schedule" />
            </div>
            <div class="form-group">
              <label class="form-label">Mode</label>
              <input id="ac-mode" class="input" value="Instructor-Led Online / Hybrid" />
            </div>
            <div class="form-group">
              <label class="form-label">Prerequisites</label>
              <input id="ac-pre" class="input" value="Basic programming familiarity" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Eligibility</label>
            <input id="ac-elig" class="input" value="Students, graduates, and aspiring engineers" />
          </div>
          <div class="form-group">
            <label class="form-label">Overview *</label>
            <textarea id="ac-over" class="textarea" rows="3" required></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Topics Covered (Comma-separated)</label>
            <input id="ac-topics" class="input" placeholder="Topic 1, Topic 2, Topic 3" />
          </div>
          <div class="form-group">
            <label class="form-label">Syllabus Modules (Comma-separated)</label>
            <input id="ac-mods" class="input" value="Module 1: Core Concepts, Module 2: Guided Implementation, Module 3: Applied Exercises" />
          </div>
          <button type="submit" class="btn btn-primary">Publish Technical Course</button>
        </form>
      </div>
    `;
  }

  function renderEnrollments() {
    const { enrollments } = adminData;
    const statuses = ["Enrollment Submitted", "Under Review", "Approved", "Active", "Completed", "Cancelled"];
    return `
      <div class="mb-2">
        <h2 class="section-title">Course Enrollments</h2>
        <p class="section-subtitle">Review enrollment requests, approve or reject enrollments, and update completion status.</p>
      </div>
      <div class="table-wrap">
        <table class="gx-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Course</th>
              <th>Fee Quoted</th>
              <th>Progress</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${enrollments
        .map(
          (e) => `
                <tr>
                  <td>
                    <strong>${GenXUI.escapeHtml(e.student ? e.student.fullName : e.userId)}</strong>
                    <div class="text-xs subtle">${GenXUI.escapeHtml(e.student ? e.student.email : "")}</div>
                    <div class="text-xs subtle">${new Date(e.enrolledAt).toLocaleString()}</div>
                  </td>
                  <td>
                    <strong>${GenXUI.escapeHtml(e.course ? e.course.title : e.courseId)}</strong>
                    ${e.skillLevel ? `<div class="text-xs subtle">Level: ${GenXUI.escapeHtml(e.skillLevel)}</div>` : ""}
                    ${e.learningObjectiveNote ? `<div class="text-xs muted">Goal: ${GenXUI.escapeHtml(e.learningObjectiveNote)}</div>` : ""}
                    ${e.additionalMessage ? `<div class="text-xs subtle">Note: ${GenXUI.escapeHtml(e.additionalMessage)}</div>` : ""}
                  </td>
                  <td>${GenXUI.formatInr(e.quotedOfferPrice)}</td>
                  <td>${e.progressPct}%</td>
                  <td>${GenXUI.formatStatusBadge(e.status)}</td>
                  <td>
                    <div class="flex-wrap">
                      <select class="select" style="width: auto; padding: 5px 8px;" data-enr-status-select="${e.id}">
                        ${statuses.map((st) => `<option value="${st}" ${e.status === st ? "selected" : ""}>${st}</option>`).join("")}
                      </select>
                      <button type="button" class="btn btn-primary btn-sm" data-save-enr-status="${e.id}">Update</button>
                    </div>
                  </td>
                </tr>
              `
        )
        .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderEnquiries() {
    const list = adminData.contactInquiries || [];
    return `
      <div class="mb-2">
        <h2 class="section-title">General Enquiries</h2>
        <p class="section-subtitle">All visitor enquiries submitted via Contact Us are stored here independently of WhatsApp.</p>
      </div>
      ${!list.length
        ? `<div class="card"><p class="muted mb-0">No general enquiries submitted yet.</p></div>`
        : `<div style="display: grid; gap: 12px;">
              ${list
          .map(
            (q) => `
                  <div class="card">
                    <div class="flex-between">
                      <div>
                        <strong>${GenXUI.escapeHtml(q.name)}</strong>
                        <span class="text-xs subtle"> • ${GenXUI.escapeHtml(q.mobile || "—")} • ${GenXUI.escapeHtml(q.email)}</span>
                      </div>
                      <span class="badge badge-primary">${GenXUI.escapeHtml(q.enquiryType || "General Enquiry")}</span>
                    </div>
                    <div class="text-sm mt-2"><strong>Subject:</strong> ${GenXUI.escapeHtml(q.subject)}</div>
                    <p class="text-xs muted mt-1 mb-1">${GenXUI.escapeHtml(q.message)}</p>
                    <div class="text-xs subtle">Submitted: ${new Date(q.createdAt).toLocaleString()}</div>
                  </div>
                `
          )
          .join("")}
            </div>`
      }
    `;
  }

  function renderStudents() {
    const { students } = adminData;
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">Manage Students</h2>
          <p class="section-subtitle">Centralized student directory. View complete internship + course activity and edit authorized profiles.</p>
        </div>
        <input id="admin-student-search" type="search" class="input" style="max-width: 260px;" placeholder="Search name, email, or college..." />
      </div>
      <div class="table-wrap">
        <table class="gx-table" id="admin-students-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Academic Profile</th>
              <th>Internships</th>
              <th>Courses</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${students
        .map(
          (s) => `
                <tr data-search-text="${GenXUI.escapeHtml((s.fullName + " " + s.email + " " + ((s.profile && s.profile.college) || "")).toLowerCase())}">
                  <td><strong>${GenXUI.escapeHtml(s.fullName)}</strong><div class="text-xs subtle">${GenXUI.escapeHtml(s.email)}</div></td>
                  <td class="text-xs">${GenXUI.escapeHtml((s.profile && s.profile.college) || "—")} • ${s.completeness}% complete</td>
                  <td><span class="badge badge-purple">${s.applicationCount}</span></td>
                  <td><span class="badge badge-primary">${s.enrollmentCount} (${s.certificateCount} certs)</span></td>
                  <td><span class="badge ${s.isActive ? "badge-success" : "badge-danger"}">${s.isActive ? "Active" : "Deactivated"}</span></td>
                  <td>
                    <div class="flex-wrap">
                      <button type="button" class="btn btn-secondary btn-sm" data-inspect-student="${s.id}">Activity & Edit</button>
                      <button type="button" class="btn btn-ghost btn-sm" data-toggle-student="${s.id}" data-next-active="${!s.isActive}">
                        ${s.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              `
        )
        .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderCertificates() {
    const { certificates, enrollments } = adminData;
    const completedWithoutCert = enrollments.filter(
      (e) => e.status === "Completed" && !certificates.some((c) => c.enrollmentId === e.id && c.status === "issued")
    );
    return `
      <div class="mb-2">
        <h2 class="section-title">Certificate Management</h2>
        <p class="section-subtitle">Certificates are issued ONLY after authorized admin approval of Completed enrollments.</p>
      </div>

      <div class="card mb-3">
        <h3 class="text-sm mb-2">Issue Authorized Certificate</h3>
        ${completedWithoutCert.length
        ? `<form id="issue-cert-form" class="flex-wrap">
                <select id="issue-cert-enr" class="select" style="flex: 1;">
                  ${completedWithoutCert
          .map(
            (e) =>
              `<option value="${e.id}">${GenXUI.escapeHtml(e.student ? e.student.fullName : e.userId)} — ${GenXUI.escapeHtml(e.course ? e.course.title : e.courseId)}</option>`
          )
          .join("")}
                </select>
                <button type="submit" class="btn btn-primary btn-sm">Approve & Issue Certificate</button>
              </form>`
        : `<p class="text-xs muted mb-0">No pending Completed enrollments awaiting certificate issuance. Mark an enrollment as "Completed" first to issue a certificate.</p>`
      }
      </div>

      <div class="table-wrap">
        <table class="gx-table">
          <thead>
            <tr>
              <th>Certificate Code</th>
              <th>Student</th>
              <th>Course</th>
              <th>Issued Date</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${certificates
        .map(
          (c) => `
                <tr>
                  <td style="font-family: var(--font-mono);">${GenXUI.escapeHtml(c.certificateCode)}</td>
                  <td>${GenXUI.escapeHtml(c.student ? c.student.fullName : c.userId)}</td>
                  <td>${GenXUI.escapeHtml(c.course ? c.course.title : c.courseId)}</td>
                  <td>${new Date(c.issuedAt).toLocaleDateString()}</td>
                  <td>${GenXUI.formatStatusBadge(c.status)}</td>
                  <td>
                    <button type="button" class="btn btn-secondary btn-sm" data-toggle-cert="${c.id}" data-next-status="${c.status === "issued" ? "revoked" : "issued"}">
                      ${c.status === "issued" ? "Revoke" : "Re-issue"}
                    </button>
                  </td>
                </tr>
              `
        )
        .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderReports() {
    const { analytics, courses, internships, contactInquiries } = adminData;
    const appMax = Math.max(1, ...Object.values(analytics.applicationsByStatus));
    const enrMax = Math.max(1, ...Object.values(analytics.enrollmentsByStatus));
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">Reports and Analytics</h2>
          <p class="section-subtitle">Centralized activity overview across internships, courses, and inquiries.</p>
        </div>
        <button type="button" id="export-csv-btn" class="btn btn-secondary btn-sm">Export KPI CSV</button>
      </div>
      <div class="grid grid-2">
        <div class="card">
          <h3 class="text-sm mb-3">Internship Applications by Status</h3>
          <div style="display: grid; gap: 10px;">
            ${Object.entries(analytics.applicationsByStatus)
        .map(
          ([k, v]) => `
                <div class="bar-row">
                  <span class="text-xs" style="font-weight: 600;">${GenXUI.escapeHtml(k)}</span>
                  <div class="progress-track"><div class="progress-fill" style="width: ${Math.round((v / appMax) * 100)}%;"></div></div>
                  <strong style="text-align: right;">${v}</strong>
                </div>
              `
        )
        .join("")}
          </div>
        </div>
        <div class="card">
          <h3 class="text-sm mb-3">Course Enrollments by Status</h3>
          <div style="display: grid; gap: 10px;">
            ${Object.entries(analytics.enrollmentsByStatus)
        .map(
          ([k, v]) => `
                <div class="bar-row">
                  <span class="text-xs" style="font-weight: 600;">${GenXUI.escapeHtml(k)}</span>
                  <div class="progress-track"><div class="progress-fill" style="width: ${Math.round((v / enrMax) * 100)}%;"></div></div>
                  <strong style="text-align: right;">${v}</strong>
                </div>
              `
        )
        .join("")}
          </div>
        </div>
      </div>

      <div class="grid grid-2 mt-3">
        <div class="card">
          <h3 class="text-sm mb-2">Applications per Internship (${internships.length})</h3>
          ${internships.map((i) => `<div class="flex-between" style="padding: 6px 0; border-bottom: 1px solid var(--border);"><span class="text-sm">${GenXUI.escapeHtml(i.title)}</span><strong>${i.applicationCount}</strong></div>`).join("")}
        </div>
        <div class="card">
          <h3 class="text-sm mb-2">Enrollments per Course (${courses.length}) & Inquiries (${contactInquiries.length})</h3>
          ${courses.map((c) => `<div class="flex-between" style="padding: 6px 0; border-bottom: 1px solid var(--border);"><span class="text-sm">${GenXUI.escapeHtml(c.title)}</span><strong>${c.enrollmentCount}</strong></div>`).join("")}
        </div>
      </div>
    `;
  }

  function renderNotifications() {
    const { students, notifications } = adminData;
    return `
      <div class="grid grid-2">
        <div class="card">
          <h2 class="section-title" style="font-size: 1.15rem;">Send Student Notification</h2>
          <form id="admin-notif-form" class="mt-3">
            <div class="form-group">
              <label class="form-label">Recipient</label>
              <select id="an-target" class="select">
                <option value="all">All Registered Students (${students.length})</option>
                ${students.map((s) => `<option value="${s.id}">${GenXUI.escapeHtml(s.fullName)} (${GenXUI.escapeHtml(s.email)})</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Category</label>
              <select id="an-category" class="select">
                <option value="system">System Announcement</option>
                <option value="internship">Internship Update</option>
                <option value="course">Course Update</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Title *</label>
              <input id="an-title" class="input" required />
            </div>
            <div class="form-group">
              <label class="form-label">Message *</label>
              <textarea id="an-msg" class="textarea" rows="3" required></textarea>
            </div>
            <button type="submit" class="btn btn-primary">Send Notification</button>
          </form>
        </div>

        <div class="card">
          <h2 class="section-title" style="font-size: 1.15rem;">Notification Log</h2>
          <div style="display: grid; gap: 8px; margin-top: 12px; max-height: 440px; overflow-y: auto;">
            ${notifications.map((n) => `
              <div style="padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg);">
                <div class="flex-between"><strong class="text-xs">${GenXUI.escapeHtml(n.title)}</strong><span class="badge badge-neutral">${GenXUI.escapeHtml(n.category)}</span></div>
                <p class="text-xs muted mt-1 mb-0">To: ${GenXUI.escapeHtml(n.studentName)} • ${GenXUI.escapeHtml(n.message)}</p>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function renderSettings() {
    const s = adminData.systemSettings;
    const p = adminData.pricingConfig;
    return `
      <div class="grid grid-2">
        <!-- Centralized Pricing Management (Single Source of Truth) -->
        <div class="card">
          <span class="badge badge-primary">Single Source of Truth</span>
          <h2 class="section-title mt-1" style="font-size: 1.2rem;">Centralized Pricing Management (₹)</h2>
          <p class="section-subtitle">Updating these values immediately updates pricing across all public & portal pages.</p>

          <form id="admin-pricing-form" class="mt-3">
            <h3 class="text-sm mb-2">Internship Programs Default Pricing</h3>
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label">Original Price (₹)</label>
                <input id="pr-int-orig" type="number" class="input" value="${p.internship.originalPrice}" min="0" />
              </div>
              <div class="form-group">
                <label class="form-label">Offer Price (₹)</label>
                <input id="pr-int-offer" type="number" class="input" value="${p.internship.offerPrice}" min="0" />
              </div>
            </div>
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label">Valid From</label>
                <input id="pr-int-from" type="date" class="input" value="${GenXUI.escapeHtml(p.internship.offerValidFrom || "")}" />
              </div>
              <div class="form-group">
                <label class="form-label">Valid Until</label>
                <input id="pr-int-until" type="date" class="input" value="${GenXUI.escapeHtml(p.internship.offerValidUntil || "")}" />
              </div>
            </div>
            <div class="form-group">
              <label style="display:flex; align-items:center; gap:8px; cursor:pointer;" class="text-sm">
                <input id="pr-int-enabled" type="checkbox" ${p.internship.offerEnabled ? "checked" : ""} />
                <span>Enable SPECIAL OFFER on Internships</span>
              </label>
            </div>

            <hr style="border:none; border-top:1px solid var(--border); margin: 16px 0;" />
            <h3 class="text-sm mb-2">Technical Courses Default Pricing</h3>
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label">Original Price (₹)</label>
                <input id="pr-crs-orig" type="number" class="input" value="${p.course.originalPrice}" min="0" />
              </div>
              <div class="form-group">
                <label class="form-label">Offer Price (₹)</label>
                <input id="pr-crs-offer" type="number" class="input" value="${p.course.offerPrice}" min="0" />
              </div>
            </div>
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label">Valid From</label>
                <input id="pr-crs-from" type="date" class="input" value="${GenXUI.escapeHtml(p.course.offerValidFrom || "")}" />
              </div>
              <div class="form-group">
                <label class="form-label">Valid Until</label>
                <input id="pr-crs-until" type="date" class="input" value="${GenXUI.escapeHtml(p.course.offerValidUntil || "")}" />
              </div>
            </div>
            <div class="form-group">
              <label style="display:flex; align-items:center; gap:8px; cursor:pointer;" class="text-sm">
                <input id="pr-crs-enabled" type="checkbox" ${p.course.offerEnabled ? "checked" : ""} />
                <span>Enable SPECIAL OFFER on Courses</span>
              </label>
            </div>

            <button type="submit" class="btn btn-primary">Save Centralized Pricing</button>
          </form>
        </div>

        <!-- System Settings -->
        <div class="card">
          <h2 class="section-title" style="font-size: 1.2rem;">Platform Governance Settings</h2>
          <form id="admin-settings-form" class="mt-3">
            <div class="form-group">
              <label style="display:flex; align-items:center; gap:8px; cursor:pointer;" class="text-sm">
                <input id="sys-reg" type="checkbox" ${s.allowStudentRegistration ? "checked" : ""} />
                <span>Allow new unified student registrations</span>
              </label>
            </div>
            <div class="form-group">
              <label style="display:flex; align-items:center; gap:8px; color: var(--text-muted);" class="text-sm">
                <input type="checkbox" disabled />
                <span>Allow external companies to post internships (<strong>Permanently Disabled</strong>)</span>
              </label>
            </div>
            <div class="form-group">
              <label class="form-label">Global Announcement Banner (Optional)</label>
              <input id="sys-banner" class="input" value="${GenXUI.escapeHtml(s.maintenanceBanner)}" placeholder="Displayed at top of Home page" />
            </div>
            <div class="flex-between mt-3">
              <button type="submit" class="btn btn-primary">Save Settings</button>
              <button type="button" id="admin-reset-db" class="btn btn-ghost" style="color: var(--danger);">Reset Demo Database</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  function renderAdminConsole() {
    const { kpis } = adminData;
    const tabs = [
      { id: "overview", label: "Admin Dashboard" },
      { id: "manage-internships", label: "Manage Internships", count: kpis.totalInternships },
      { id: "add-internship", label: "Add Internship" },
      { id: "applications", label: "Internship Applications", count: kpis.totalApplications },
      { id: "manage-courses", label: "Manage Courses", count: kpis.totalCourses },
      { id: "add-course", label: "Add Course" },
      { id: "enrollments", label: "Course Enrollments", count: kpis.totalEnrollments },
      { id: "enquiries", label: "General Enquiries", count: (adminData.contactInquiries || []).length },
      { id: "students", label: "Manage Students", count: kpis.totalStudents },
      { id: "certificates", label: "Certificate Management", count: adminData.certificates.length },
      { id: "reports", label: "Reports and Analytics" },
      { id: "notifications", label: "Notifications" },
      { id: "settings", label: "Settings & Pricing" }
    ];

    let bodyHtml = "";
    if (activeTab === "manage-internships") bodyHtml = renderManageInternships();
    else if (activeTab === "add-internship") bodyHtml = renderAddInternship();
    else if (activeTab === "applications") bodyHtml = renderApplications();
    else if (activeTab === "manage-courses") bodyHtml = renderManageCourses();
    else if (activeTab === "add-course") bodyHtml = renderAddCourse();
    else if (activeTab === "enrollments") bodyHtml = renderEnrollments();
    else if (activeTab === "enquiries") bodyHtml = renderEnquiries();
    else if (activeTab === "students") bodyHtml = renderStudents();
    else if (activeTab === "certificates") bodyHtml = renderCertificates();
    else if (activeTab === "reports") bodyHtml = renderReports();
    else if (activeTab === "notifications") bodyHtml = renderNotifications();
    else if (activeTab === "settings") bodyHtml = renderSettings();
    else bodyHtml = renderOverview();

    root.innerHTML = `
      <div class="dashboard-shell">
        <aside class="sidebar" aria-label="Admin Portal Navigation">
          <div class="sidebar-label">S.N.R.S. GENXERAAI Admin</div>
          <div class="sidebar-nav">
            ${tabs
        .map(
          (t) => `
                <button type="button" class="sidebar-btn ${activeTab === t.id ? "active" : ""}" data-switch-tab="${t.id}">
                  <span>${t.label}</span>
                  ${t.count !== undefined ? `<span class="count-chip">${t.count}</span>` : ""}
                </button>
              `
        )
        .join("")}
          </div>
        </aside>

        <div>
          <div class="flex-between mb-2">
            <div>
              <span class="badge badge-navy">Centralized Administration</span>
              <h1 class="section-title mt-1" style="font-size: 1.55rem;">S.N.R.S. GENXERAAI Admin Console</h1>
            </div>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;

    attachHandlers();
  }

  function attachHandlers() {
    root.querySelectorAll("[data-switch-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.getAttribute("data-switch-tab");
        const url = new URL(window.location.href);
        url.searchParams.set("tab", activeTab);
        window.history.replaceState({}, "", url);
        renderAdminConsole();
      });
    });

    root.querySelectorAll("[data-inspect-student]").forEach((btn) => {
      btn.addEventListener("click", () => openStudentModal(btn.getAttribute("data-inspect-student")));
    });

    root.querySelectorAll("[data-toggle-student]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await GenXAPI.updateAdminStudent(btn.getAttribute("data-toggle-student"), {
          isActive: btn.getAttribute("data-next-active") === "true"
        });
        await loadAndRender();
        GenXUI.showToast("Student account status updated.");
      });
    });

    const stuSearch = document.getElementById("admin-student-search");
    if (stuSearch) {
      stuSearch.addEventListener("input", () => {
        const q = stuSearch.value.trim().toLowerCase();
        document.querySelectorAll("#admin-students-table tbody tr").forEach((tr) => {
          tr.style.display = !q || (tr.getAttribute("data-search-text") || "").includes(q) ? "" : "none";
        });
      });
    }

    const addIntForm = document.getElementById("add-internship-form");
    if (addIntForm) {
      addIntForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        await GenXAPI.createAdminInternship({
          title: document.getElementById("ai-title").value.trim(),
          category: document.getElementById("ai-cat").value.trim(),
          duration: document.getElementById("ai-dur").value.trim(),
          mode: document.getElementById("ai-mode").value.trim(),
          applyDeadline: document.getElementById("ai-deadline").value,
          eligibility: document.getElementById("ai-elig").value.trim(),
          shortDescription: document.getElementById("ai-desc").value.trim(),
          technologiesCovered: document.getElementById("ai-tech").value.trim()
        });
        activeTab = "manage-internships";
        await loadAndRender();
        GenXUI.showToast("Internship program published!");
      });
    }

    root.querySelectorAll("[data-edit-intern]").forEach((btn) => {
      btn.addEventListener("click", () => openEditInternshipModal(btn.getAttribute("data-edit-intern")));
    });

    root.querySelectorAll("[data-toggle-intern]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await GenXAPI.updateAdminInternship(btn.getAttribute("data-toggle-intern"), {
          status: btn.getAttribute("data-next-status")
        });
        await loadAndRender();
        GenXUI.showToast("Internship visibility updated.");
      });
    });

    root.querySelectorAll("[data-delete-intern]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const title = btn.getAttribute("data-intern-title");
        if (!window.confirm(`Delete internship "${title}"?`)) return;
        await GenXAPI.deleteAdminInternship(btn.getAttribute("data-delete-intern"));
        await loadAndRender();
        GenXUI.showToast("Internship deleted.");
      });
    });

    // Applications filter & save
    const appSearch = document.getElementById("admin-app-search");
    const appFilter = document.getElementById("admin-app-filter");
    function filterApps() {
      const q = appSearch ? appSearch.value.trim().toLowerCase() : "";
      const st = appFilter ? appFilter.value : "all";
      document.querySelectorAll("[data-app-card]").forEach((card) => {
        const matchesQ = !q || (card.getAttribute("data-app-search") || "").includes(q);
        const matchesSt = st === "all" || card.getAttribute("data-app-status") === st;
        card.style.display = matchesQ && matchesSt ? "" : "none";
      });
    }
    if (appSearch) appSearch.addEventListener("input", filterApps);
    if (appFilter) appFilter.addEventListener("change", filterApps);

    root.querySelectorAll("[data-save-app-status]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const appId = btn.getAttribute("data-save-app-status");
        const status = root.querySelector(`[data-app-status-select="${appId}"]`).value;
        const internalNotes = root.querySelector(`[data-app-note-input="${appId}"]`).value.trim();
        await GenXAPI.updateApplicationStatus(appId, { status, internalNotes });
        await loadAndRender();
        GenXUI.showToast("Application updated & student notified.");
      });
    });

    const addCourseForm = document.getElementById("add-course-form");
    if (addCourseForm) {
      addCourseForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        await GenXAPI.createAdminCourse({
          title: document.getElementById("ac-title").value.trim(),
          category: document.getElementById("ac-cat").value.trim(),
          duration: document.getElementById("ac-dur").value.trim(),
          mode: document.getElementById("ac-mode").value.trim(),
          prerequisites: document.getElementById("ac-pre").value.trim(),
          eligibility: document.getElementById("ac-elig").value.trim(),
          overview: document.getElementById("ac-over").value.trim(),
          topicsCovered: document.getElementById("ac-topics").value.trim(),
          modulesText: document.getElementById("ac-mods").value.trim()
        });
        activeTab = "manage-courses";
        await loadAndRender();
        GenXUI.showToast("Technical course published!");
      });
    }

    root.querySelectorAll("[data-edit-course]").forEach((btn) => {
      btn.addEventListener("click", () => openEditCourseModal(btn.getAttribute("data-edit-course")));
    });

    root.querySelectorAll("[data-toggle-course]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await GenXAPI.updateAdminCourse(btn.getAttribute("data-toggle-course"), {
          status: btn.getAttribute("data-next-status")
        });
        await loadAndRender();
        GenXUI.showToast("Course visibility updated.");
      });
    });

    const resForm = document.getElementById("add-resource-form");
    if (resForm) {
      resForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        await GenXAPI.createLearningResource({
          courseId: document.getElementById("res-course").value,
          resourceType: document.getElementById("res-type").value,
          title: document.getElementById("res-title").value.trim(),
          url: document.getElementById("res-url").value.trim(),
          description: document.getElementById("res-desc").value.trim()
        });
        await loadAndRender();
        GenXUI.showToast("Learning resource attached.");
      });
    }

    root.querySelectorAll("[data-save-enr-status]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const enrId = btn.getAttribute("data-save-enr-status");
        const status = root.querySelector(`[data-enr-status-select="${enrId}"]`).value;
        await GenXAPI.updateEnrollmentStatus(enrId, { status });
        await loadAndRender();
        GenXUI.showToast("Enrollment status updated & student notified.");
      });
    });

    const issueCertForm = document.getElementById("issue-cert-form");
    if (issueCertForm) {
      issueCertForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        await GenXAPI.issueCertificate(document.getElementById("issue-cert-enr").value);
        await loadAndRender();
        GenXUI.showToast("Authorized certificate issued!");
      });
    }

    root.querySelectorAll("[data-toggle-cert]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await GenXAPI.updateCertificateStatus(
          btn.getAttribute("data-toggle-cert"),
          btn.getAttribute("data-next-status")
        );
        await loadAndRender();
        GenXUI.showToast("Certificate status updated.");
      });
    });

    const notifForm = document.getElementById("admin-notif-form");
    if (notifForm) {
      notifForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const res = await GenXAPI.sendAdminNotification({
          userId: document.getElementById("an-target").value,
          category: document.getElementById("an-category").value,
          title: document.getElementById("an-title").value.trim(),
          message: document.getElementById("an-msg").value.trim()
        });
        await loadAndRender();
        GenXUI.showToast(`Sent to ${res.sentCount} student(s).`);
      });
    }

    const exportBtn = document.getElementById("export-csv-btn");
    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        const rows = [["Metric", "Value"]];
        Object.entries(adminData.kpis).forEach(([k, v]) => rows.push([k, v]));
        const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "snrs-genxeraai-analytics.csv";
        a.click();
      });
    }

    const pricingForm = document.getElementById("admin-pricing-form");
    if (pricingForm) {
      pricingForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        await GenXAPI.updateAdminPricing({
          internship: {
            originalPrice: Number(document.getElementById("pr-int-orig").value),
            offerPrice: Number(document.getElementById("pr-int-offer").value),
            offerValidFrom: document.getElementById("pr-int-from").value,
            offerValidUntil: document.getElementById("pr-int-until").value,
            offerEnabled: document.getElementById("pr-int-enabled").checked
          },
          course: {
            originalPrice: Number(document.getElementById("pr-crs-orig").value),
            offerPrice: Number(document.getElementById("pr-crs-offer").value),
            offerValidFrom: document.getElementById("pr-crs-from").value,
            offerValidUntil: document.getElementById("pr-crs-until").value,
            offerEnabled: document.getElementById("pr-crs-enabled").checked
          }
        });
        await loadAndRender();
        GenXUI.showToast("Centralized pricing updated across entire portal!");
      });
    }

    const sysForm = document.getElementById("admin-settings-form");
    if (sysForm) {
      sysForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        await GenXAPI.updateSystemSettings({
          allowStudentRegistration: document.getElementById("sys-reg").checked,
          maintenanceBanner: document.getElementById("sys-banner").value.trim()
        });
        await loadAndRender();
        GenXUI.showToast("Platform settings saved.");
      });
    }

    const resetBtn = document.getElementById("admin-reset-db");
    if (resetBtn) {
      resetBtn.addEventListener("click", async () => {
        if (!window.confirm("Reset demo database back to initial seed data?")) return;
        await GenXAPI.resetDemoDatabase();
        await loadAndRender();
        GenXUI.showToast("Demo database restored.");
      });
    }
  }

  async function loadAndRender() {
    const me = await GenXAPI.fetchMe();
    GenXUI.renderNavbar("admin");
    if (!me || !GenXAPI.isAdmin(me.user)) {
      renderAccessDenied(me ? me.user : null);
      return;
    }
    adminData = await GenXAPI.getAdminOverview();
    renderAdminConsole();
  }

  await loadAndRender();
})();
