(async function () {
  GenXUI.renderNavbar("dashboard");
  GenXUI.renderFooter();
  GenXContact.WhatsAppChatWidget.init();

  const root = document.getElementById("dashboard-root");
  const backdrop = document.getElementById("dash-modal-backdrop");
  const modalTitle = document.getElementById("dash-modal-title");
  const modalBadge = document.getElementById("dash-modal-badge");
  const modalBody = document.getElementById("dash-modal-body");
  const modalClose = document.getElementById("dash-modal-close");

  const params = new URLSearchParams(window.location.search);
  let activeTab = params.get("tab") || "overview";
  let dashData = null;
  let allInternships = [];
  let allCourses = [];

  function closeModal() {
    backdrop.classList.remove("open");
  }

  modalClose.addEventListener("click", closeModal);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  function renderUnauthenticated() {
    root.innerHTML = `
      <div class="section" style="max-width: 560px; margin: 0 auto;">
        <div class="card">
          <span class="badge badge-primary">S.N.R.S. GENXERAAI Student Portal</span>
          <h1 class="section-title mt-2">Login to access your Unified Student Dashboard</h1>
          <p class="muted text-sm mt-1">
            Manage your Profile, Internship Applications, Course Enrollments, Learning Resources,
            Certificates, and Notifications from one account.
          </p>
          <div class="flex-wrap mt-3">
            <a href="auth.html?redirect=dashboard.html" class="btn btn-primary">Student Login / Register</a>
            <button type="button" id="dash-demo-btn" class="btn btn-secondary">
              Demo Student (aarav@genxeraai.com)
            </button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("dash-demo-btn").addEventListener("click", async () => {
      try {
        await GenXAPI.login({ email: "aarav@genxeraai.com", password: "Student@123" });
        await loadAndRender();
      } catch (err) {
        GenXUI.showToast(err.message);
      }
    });
  }

  function renderAdminNotice() {
    root.innerHTML = `
      <div class="section" style="max-width: 560px; margin: 0 auto;">
        <div class="card">
          <span class="badge badge-navy">Administrator Session</span>
          <h1 class="section-title mt-2">Signed in as S.N.R.S. GENXERAAI Administrator</h1>
          <p class="muted text-sm mt-1">
            Use the Centralized Admin Portal to manage internships, courses, pricing, students, applications, enrollments, and certificates.
          </p>
          <div class="flex-wrap mt-3">
            <a href="admin.html" class="btn btn-primary">Open Admin Portal →</a>
          </div>
        </div>
      </div>
    `;
  }

  function renderPipeline(status) {
    const steps = ["Applied", "Under Review", "Shortlisted", "Selected"];
    if (status === "Rejected") {
      return `
        <div class="pipeline">
          <span class="pipeline-step done">Applied</span>
          <span class="pipeline-step rejected">Rejected</span>
        </div>
      `;
    }
    const idx = steps.indexOf(status);
    return `
      <div class="pipeline">
        ${steps
          .map((s, i) => {
            let cls = "pipeline-step";
            if (i < idx) cls += " done";
            else if (i === idx) cls += " current";
            return `<span class="${cls}">${s}</span>`;
          })
          .join("")}
      </div>
    `;
  }

  function openCoursePlayer(enrollmentId) {
    const enr = dashData.enrollments.find((e) => e.id === enrollmentId);
    if (!enr || !enr.course) return;

    modalTitle.textContent = enr.course.title;
    modalBadge.textContent = `${enr.status} • ${enr.progressPct}%`;
    modalBadge.className = "badge " + (enr.status === "Completed" ? "badge-success" : "badge-primary");

    const completedSet = new Set(enr.completedModuleIds || []);
    const unlocked = ["Approved", "Active", "Completed"].includes(enr.status);

    modalBody.innerHTML = `
      ${
        !unlocked
          ? `<div class="banner banner-warning"><span>Status is <strong>${GenXUI.escapeHtml(enr.status)}</strong>. Modules unlock once approved by S.N.R.S. GENXERAAI admin.</span></div>`
          : `<p class="muted text-sm mb-2">Track completed syllabus modules. Official certificates are issued after authorized admin verification.</p>`
      }
      <div class="progress-track mb-2">
        <div class="progress-fill" style="width: ${enr.progressPct}%;"></div>
      </div>
      <div style="display: grid; gap: 10px; margin-top: 14px;">
        ${enr.modules
          .map(
            (m) => `
            <label style="display: flex; align-items: flex-start; gap: 10px; padding: 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: ${completedSet.has(m.id) ? "var(--success-soft)" : "var(--bg)"}; cursor: ${unlocked ? "pointer" : "not-allowed"};">
              <input type="checkbox" data-module-id="${m.id}" ${completedSet.has(m.id) ? "checked" : ""} ${unlocked ? "" : "disabled"} style="margin-top: 3px;" />
              <div>
                <strong class="text-sm">${GenXUI.escapeHtml(m.title)}</strong>
                <div class="text-xs subtle">${GenXUI.escapeHtml(m.summary || "")}</div>
              </div>
            </label>
          `
          )
          .join("")}
      </div>
      ${
        enr.certificate
          ? `<div class="banner banner-success mt-3 mb-0">
              <span>Authorized Certificate Issued (${GenXUI.escapeHtml(enr.certificate.certificateCode)})</span>
              <button type="button" id="open-cert-from-player" class="btn btn-success btn-sm">View Certificate</button>
            </div>`
          : ""
      }
    `;
    backdrop.classList.add("open");

    modalBody.querySelectorAll("input[data-module-id]").forEach((cb) => {
      cb.addEventListener("change", async () => {
        try {
          await GenXAPI.toggleCourseModule(enrollmentId, cb.getAttribute("data-module-id"));
          await loadAndRender();
          openCoursePlayer(enrollmentId);
        } catch (err) {
          GenXUI.showToast(err.message);
        }
      });
    });

    const certBtn = document.getElementById("open-cert-from-player");
    if (certBtn) {
      certBtn.addEventListener("click", () => openCertificateModal(enr.certificate.id));
    }
  }

  function openCertificateModal(certId) {
    const cert = dashData.certificates.find((c) => c.id === certId);
    if (!cert) return;

    modalTitle.textContent = "S.N.R.S. GENXERAAI Official Certificate";
    modalBadge.textContent = cert.certificateCode;
    modalBadge.className = "badge badge-success";

    modalBody.innerHTML = `
      <div style="border: 2px solid var(--navy); border-radius: var(--radius-md); padding: 28px; text-align: center; background: linear-gradient(135deg, #ffffff, #eff6ff);">
        <img src="assets/logo.jpg" alt="S.N.R.S. GENXERAAI Logo" style="width: 64px; height: 64px; border-radius: 50%; object-fit: cover; margin: 0 auto 10px; display: block;" />
        <div class="badge badge-navy">S.N.R.S. GENXERAAI • Where Curiosity Meets Clarity</div>
        <h3 style="margin: 16px 0 6px; font-size: 1.45rem;">${GenXUI.escapeHtml(cert.studentName)}</h3>
        <p class="muted text-sm">has completed the technical course</p>
        <h4 style="margin: 8px 0 14px; font-size: 1.2rem; color: var(--primary);">${GenXUI.escapeHtml(cert.courseTitle)}</h4>
        <p class="text-xs subtle mb-0">
          Certificate ID: ${GenXUI.escapeHtml(cert.certificateCode)} • Issued ${new Date(cert.issuedAt).toLocaleDateString()}
        </p>
      </div>
      <div class="flex-between mt-3">
        <span class="text-xs subtle">${GenXUI.escapeHtml(cert.notes || "")}</span>
        <button type="button" class="btn btn-secondary btn-sm" onclick="window.print()">Print / Save PDF</button>
      </div>
    `;
    backdrop.classList.add("open");
  }

  function openHistoryModal(title, badgeText, historyList, extraHtml = "") {
    modalTitle.textContent = title;
    modalBadge.textContent = badgeText;
    modalBadge.className = "badge badge-neutral";

    modalBody.innerHTML = `
      ${extraHtml}
      <h3 class="text-sm mt-3 mb-2">Status History</h3>
      <div style="display: grid; gap: 8px;">
        ${(historyList || [])
          .map(
            (h) => `
            <div style="padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg);">
              <div class="flex-between">
                <span class="text-sm"><strong>${GenXUI.escapeHtml(h.fromStatus ? h.fromStatus + " → " + h.toStatus : h.toStatus)}</strong></span>
                <span class="text-xs subtle">${new Date(h.changedAt).toLocaleString()}</span>
              </div>
              <p class="text-xs muted mt-1 mb-0">${GenXUI.escapeHtml(h.note)}</p>
            </div>
          `
          )
          .join("")}
      </div>
    `;
    backdrop.classList.add("open");
  }

  function renderOverview() {
    const { stats, completeness, applications, enrollments } = dashData;
    return `
      ${
        completeness < 100
          ? `<div class="banner banner-warning">
              <span><strong>Profile ${completeness}% complete</strong> — Complete your resume & academic details once in My Profile.</span>
              <button type="button" class="btn btn-secondary btn-sm" data-switch-tab="profile">Update My Profile</button>
            </div>`
          : ""
      }

      <!-- 6 Required Separate Statistics -->
      <div class="grid grid-2">
        <div class="card">
          <div class="flex-between mb-2">
            <span class="badge badge-purple">Internship Applications</span>
            <button type="button" class="btn btn-ghost btn-sm" data-switch-tab="explore-internships">Explore →</button>
          </div>
          <div class="grid grid-3" style="gap: 12px;">
            <div>
              <span class="text-xs subtle">Total Applications</span>
              <div style="font-size: 1.6rem; font-weight: 800; color: var(--navy);">${stats.internships.total}</div>
            </div>
            <div>
              <span class="text-xs subtle">Pending / Review</span>
              <div style="font-size: 1.6rem; font-weight: 800; color: var(--primary);">${stats.internships.pending}</div>
            </div>
            <div>
              <span class="text-xs subtle">Selected</span>
              <div style="font-size: 1.6rem; font-weight: 800; color: var(--success);">${stats.internships.selected}</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="flex-between mb-2">
            <span class="badge badge-success">Course Enrollments</span>
            <button type="button" class="btn btn-ghost btn-sm" data-switch-tab="explore-courses">Explore →</button>
          </div>
          <div class="grid grid-3" style="gap: 12px;">
            <div>
              <span class="text-xs subtle">Total Enrollments</span>
              <div style="font-size: 1.6rem; font-weight: 800; color: var(--navy);">${stats.courses.total}</div>
            </div>
            <div>
              <span class="text-xs subtle">Active Courses</span>
              <div style="font-size: 1.6rem; font-weight: 800; color: var(--primary);">${stats.courses.active}</div>
            </div>
            <div>
              <span class="text-xs subtle">Completed Courses</span>
              <div style="font-size: 1.6rem; font-weight: 800; color: var(--success);">${stats.courses.completed}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-2 mt-3">
        <section class="card">
          <div class="flex-between mb-2">
            <h2 class="section-title" style="font-size: 1.1rem;">Recent Internship Applications</h2>
            <button type="button" class="btn btn-ghost btn-sm" data-switch-tab="applications">View All</button>
          </div>
          <div style="display: grid; gap: 10px;">
            ${
              applications.length
                ? applications.slice(0, 3).map((a) => `
                    <div class="card" style="padding: 12px; background: var(--bg);">
                      <div class="flex-between">
                        <strong>${GenXUI.escapeHtml(a.internship ? a.internship.title : a.internshipId)}</strong>
                        ${GenXUI.formatStatusBadge(a.status)}
                      </div>
                      <p class="text-xs subtle mt-1 mb-0">Applied ${new Date(a.appliedAt).toLocaleDateString()}</p>
                    </div>
                  `).join("")
                : `<p class="muted text-sm mb-0">No internship applications yet.</p>`
            }
          </div>
        </section>

        <section class="card">
          <div class="flex-between mb-2">
            <h2 class="section-title" style="font-size: 1.1rem;">Recent Course Enrollments</h2>
            <button type="button" class="btn btn-ghost btn-sm" data-switch-tab="enrollments">View All</button>
          </div>
          <div style="display: grid; gap: 10px;">
            ${
              enrollments.length
                ? enrollments.slice(0, 3).map((e) => `
                    <div class="card" style="padding: 12px; background: var(--bg);">
                      <div class="flex-between">
                        <strong>${GenXUI.escapeHtml(e.course ? e.course.title : e.courseId)}</strong>
                        ${GenXUI.formatStatusBadge(e.status)}
                      </div>
                      <div class="progress-track mt-2"><div class="progress-fill" style="width: ${e.progressPct}%;"></div></div>
                    </div>
                  `).join("")
                : `<p class="muted text-sm mb-0">No course enrollments yet.</p>`
            }
          </div>
        </section>
      </div>

      <div class="mt-3">
        ${GenXContact.ContactDetails.getEnquiryStripHtml({
          title: "Student Support & Enquiry",
          subtitle: "Need help with your internship applications, course enrollments, or certificates?"
        })}
      </div>
    `;
  }

  function renderProfile() {
    const { user, profile, completeness } = dashData;
    const prof = profile || {};
    return `
      <div class="card">
        <div class="flex-between mb-2">
          <div>
            <h2 class="section-title">My Profile</h2>
            <p class="section-subtitle">Single StudentProfile linked across all S.N.R.S. GENXERAAI internships and courses.</p>
          </div>
          <span class="badge ${completeness === 100 ? "badge-success" : "badge-warning"}">${completeness}% Complete</span>
        </div>

        <form id="profile-form" class="mt-3">
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label" for="prof-name">Full Name</label>
              <input id="prof-name" type="text" class="input" required value="${GenXUI.escapeHtml(user.fullName)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-email">Email Address</label>
              <input id="prof-email" type="email" class="input" disabled value="${GenXUI.escapeHtml(user.email)}" />
            </div>
          </div>

          <div class="grid grid-3">
            <div class="form-group">
              <label class="form-label" for="prof-mobile">Mobile Number</label>
              <input id="prof-mobile" type="tel" class="input" required value="${GenXUI.escapeHtml(prof.mobile)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-location">Location</label>
              <input id="prof-location" type="text" class="input" value="${GenXUI.escapeHtml(prof.location)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-grad">Graduation Year</label>
              <input id="prof-grad" type="number" class="input" value="${GenXUI.escapeHtml(prof.graduationYear || 2027)}" />
            </div>
          </div>

          <div class="grid grid-3">
            <div class="form-group">
              <label class="form-label" for="prof-college">College / University</label>
              <input id="prof-college" type="text" class="input" value="${GenXUI.escapeHtml(prof.college)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-degree">Degree</label>
              <input id="prof-degree" type="text" class="input" value="${GenXUI.escapeHtml(prof.degree)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-dept">Department</label>
              <input id="prof-dept" type="text" class="input" value="${GenXUI.escapeHtml(prof.department)}" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="prof-skills">Skills (Comma-separated)</label>
            <input id="prof-skills" type="text" class="input" value="${GenXUI.escapeHtml(prof.skillsCsv)}" />
          </div>

          <div class="grid grid-3">
            <div class="form-group">
              <label class="form-label" for="prof-resume">Resume URL</label>
              <input id="prof-resume" type="url" class="input" value="${GenXUI.escapeHtml(prof.resumeUrl)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-github">GitHub URL</label>
              <input id="prof-github" type="url" class="input" value="${GenXUI.escapeHtml(prof.githubUrl)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prof-linkedin">LinkedIn URL</label>
              <input id="prof-linkedin" type="url" class="input" value="${GenXUI.escapeHtml(prof.linkedinUrl)}" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="prof-bio">Bio</label>
            <textarea id="prof-bio" class="textarea" rows="3">${GenXUI.escapeHtml(prof.bio)}</textarea>
          </div>

          <button type="submit" class="btn btn-primary">Save My Profile</button>
        </form>
      </div>
    `;
  }

  function renderExploreInternships() {
    const appliedIds = new Set(dashData.applications.map((a) => a.internshipId));
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">Explore Internships</h2>
          <p class="section-subtitle">Official S.N.R.S. GENXERAAI internship tracks (9 programs).</p>
        </div>
        <a href="internships.html" class="btn btn-secondary btn-sm">Full Filter View →</a>
      </div>
      <div class="grid grid-2">
        ${allInternships
          .map((item) => {
            const isApplied = appliedIds.has(item.id);
            return `
              <article class="card">
                <div class="flex-between">
                  <span class="badge badge-purple">${GenXUI.escapeHtml(item.category)}</span>
                  <span class="badge badge-neutral">${GenXUI.escapeHtml(item.mode)}</span>
                </div>
                <h3 class="mt-2 mb-1">${GenXUI.escapeHtml(item.title)}</h3>
                <p class="muted text-sm">${GenXUI.escapeHtml(item.shortDescription)}</p>
                ${GenXUI.renderPricingBlock(item.pricing)}
                <div class="flex-between mt-3">
                  <a href="internship-details.html?id=${encodeURIComponent(item.id)}" class="btn btn-ghost btn-sm">Details</a>
                  ${
                    isApplied
                      ? `<span class="badge badge-success">Already Applied</span>`
                      : `<a href="internship-details.html?id=${encodeURIComponent(item.id)}&apply=1" class="btn btn-primary btn-sm">Apply Now</a>`
                  }
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function renderApplications() {
    const { applications } = dashData;
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">My Internship Applications</h2>
          <p class="section-subtitle">Independent tracking for internship applications and status updates.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-switch-tab="explore-internships">Explore Internships</button>
      </div>
      ${
        !applications.length
          ? `<div class="card"><p class="muted mb-0">No internship applications yet.</p></div>`
          : `<div style="display: grid; gap: 14px;">
              ${applications
                .map((app) => {
                  const role = app.internship || {};
                  return `
                    <article class="card">
                      <div class="flex-between">
                        <div>
                          <h3 class="mb-0">${GenXUI.escapeHtml(role.title || app.internshipId)}</h3>
                          <p class="text-xs subtle mt-1">${GenXUI.escapeHtml(role.category || "")} • ${GenXUI.escapeHtml(role.mode || "")}</p>
                        </div>
                        ${GenXUI.formatStatusBadge(app.status)}
                      </div>
                      ${renderPipeline(app.status)}
                      <div class="flex-between mt-3" style="padding-top: 12px; border-top: 1px solid var(--border);">
                        <span class="text-xs subtle">Applied ${new Date(app.appliedAt).toLocaleDateString()} • Updated ${new Date(app.updatedAt).toLocaleDateString()}</span>
                        <button type="button" class="btn btn-secondary btn-sm" data-app-history-id="${app.id}">Details & History</button>
                      </div>
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }
    `;
  }

  function renderExploreCourses() {
    const enrolledIds = new Set(dashData.enrollments.map((e) => e.courseId));
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">Explore Courses</h2>
          <p class="section-subtitle">Official S.N.R.S. GENXERAAI technical courses.</p>
        </div>
        <a href="courses.html" class="btn btn-secondary btn-sm">Full Catalog View →</a>
      </div>
      <div class="grid grid-3">
        ${allCourses
          .map((c) => {
            const isEnrolled = enrolledIds.has(c.id);
            return `
              <article class="card">
                <span class="badge badge-success">${GenXUI.escapeHtml(c.category)}</span>
                <h3 class="mt-2 mb-1">${GenXUI.escapeHtml(c.title)}</h3>
                <p class="muted text-sm">${GenXUI.escapeHtml(c.overview)}</p>
                ${GenXUI.renderPricingBlock(c.pricing)}
                <div class="flex-between mt-3">
                  <a href="course-details.html?id=${encodeURIComponent(c.id)}" class="btn btn-ghost btn-sm">Details</a>
                  ${
                    isEnrolled
                      ? `<span class="badge badge-primary">Enrolled</span>`
                      : `<a href="course-details.html?id=${encodeURIComponent(c.id)}&enroll=1" class="btn btn-primary btn-sm">Enroll Now</a>`
                  }
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function renderEnrollments() {
    const { enrollments } = dashData;
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">My Course Enrollments</h2>
          <p class="section-subtitle">Separate tracking for course enrollment status and module progress.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-switch-tab="explore-courses">Explore Courses</button>
      </div>
      ${
        !enrollments.length
          ? `<div class="card"><p class="muted mb-0">No course enrollments yet.</p></div>`
          : `<div class="grid grid-2">
              ${enrollments
                .map((enr) => {
                  const c = enr.course || {};
                  return `
                    <article class="card">
                      <div class="flex-between">
                        <span class="badge badge-neutral">${GenXUI.escapeHtml(c.category || "")}</span>
                        ${GenXUI.formatStatusBadge(enr.status)}
                      </div>
                      <h3 class="mt-2 mb-1">${GenXUI.escapeHtml(c.title || enr.courseId)}</h3>
                      <p class="text-xs subtle mb-2">Fee Quoted: ${GenXUI.formatInr(enr.quotedOfferPrice)} • Progress: ${enr.progressPct}%</p>
                      <div class="progress-track"><div class="progress-fill" style="width: ${enr.progressPct}%;"></div></div>
                      <div class="flex-between mt-3">
                        <button type="button" class="btn btn-primary btn-sm" data-player-id="${enr.id}">
                          ${["Approved", "Active", "Completed"].includes(enr.status) ? "Open Course Modules" : "View Syllabus"}
                        </button>
                        <button type="button" class="btn btn-ghost btn-sm" data-enr-history-id="${enr.id}">Status History</button>
                      </div>
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }
    `;
  }

  function renderResources() {
    const { learningResources } = dashData;
    return `
      <div class="mb-2">
        <h2 class="section-title">Learning Resources</h2>
        <p class="section-subtitle">Official guides, exercises, and lab references for your approved/active courses.</p>
      </div>
      ${
        !learningResources.length
          ? `<div class="card"><p class="muted mb-0">Resources unlock once a course enrollment is Approved or Active.</p></div>`
          : `<div class="grid grid-2">
              ${learningResources
                .map(
                  (r) => `
                  <article class="card">
                    <div class="flex-between">
                      <span class="badge badge-primary">${GenXUI.escapeHtml(r.resourceType.toUpperCase())}</span>
                      <span class="text-xs subtle">${GenXUI.escapeHtml(r.courseTitle)}</span>
                    </div>
                    <h3 class="mt-2 mb-1" style="font-size: 1.05rem;">${GenXUI.escapeHtml(r.title)}</h3>
                    <p class="muted text-sm">${GenXUI.escapeHtml(r.description)}</p>
                    <a href="${GenXUI.escapeHtml(r.url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm mt-2">Open Resource ↗</a>
                  </article>
                `
                )
                .join("")}
            </div>`
      }
    `;
  }

  function renderCertificates() {
    const { certificates } = dashData;
    return `
      <div class="mb-2">
        <h2 class="section-title">Certificates</h2>
        <p class="section-subtitle">Authorized S.N.R.S. GENXERAAI certificates approved and issued by administration.</p>
      </div>
      ${
        !certificates.length
          ? `<div class="card"><p class="muted mb-0">No certificates issued yet. Certificates appear here once approved by S.N.R.S. GENXERAAI administration.</p></div>`
          : `<div class="grid grid-2">
              ${certificates
                .map(
                  (cert) => `
                  <article class="card">
                    <div class="flex-between">
                      <span class="badge badge-success">Authorized</span>
                      <span class="text-xs" style="font-family: var(--font-mono);">${GenXUI.escapeHtml(cert.certificateCode)}</span>
                    </div>
                    <h3 class="mt-2 mb-1">${GenXUI.escapeHtml(cert.courseTitle)}</h3>
                    <p class="text-xs subtle">Issued ${new Date(cert.issuedAt).toLocaleDateString()}</p>
                    <button type="button" class="btn btn-primary btn-sm mt-2" data-cert-id="${cert.id}">View & Print Certificate</button>
                  </article>
                `
                )
                .join("")}
            </div>`
      }
    `;
  }

  function renderNotifications() {
    const { notifications } = dashData;
    return `
      <div class="flex-between mb-2">
        <div>
          <h2 class="section-title">Notifications</h2>
          <p class="section-subtitle">Updates on your internship applications, course enrollments, and certificates.</p>
        </div>
        <button type="button" id="mark-all-read-btn" class="btn btn-secondary btn-sm">Mark All Read</button>
      </div>
      ${
        !notifications.length
          ? `<div class="card"><p class="muted mb-0">No notifications yet.</p></div>`
          : `<div style="display: grid; gap: 10px;">
              ${notifications
                .map(
                  (n) => `
                  <div class="card" style="padding: 14px; border-left: 4px solid ${n.isRead ? "var(--border)" : "var(--primary)"};">
                    <div class="flex-between">
                      <div class="flex-wrap">
                        <span class="badge badge-neutral">${GenXUI.escapeHtml(n.category)}</span>
                        <strong>${GenXUI.escapeHtml(n.title)}</strong>
                        ${!n.isRead ? `<span class="badge badge-primary">Unread</span>` : ""}
                      </div>
                      <span class="text-xs subtle">${new Date(n.createdAt).toLocaleString()}</span>
                    </div>
                    <p class="muted text-sm mt-1 mb-2">${GenXUI.escapeHtml(n.message)}</p>
                    ${!n.isRead ? `<button type="button" class="btn btn-ghost btn-sm" data-mark-read-id="${n.id}">Mark Read</button>` : ""}
                  </div>
                `
                )
                .join("")}
            </div>`
      }
    `;
  }

  function renderSettings() {
    const { user } = dashData;
    const s = user.settings || { emailNotifications: true, portalAlerts: true };
    return `
      <div class="card">
        <h2 class="section-title">Account Settings</h2>
        <p class="section-subtitle">Manage your single S.N.R.S. GENXERAAI student credentials and preferences.</p>

        <form id="account-settings-form" class="mt-3" style="max-width: 520px;">
          <div class="form-group">
            <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
              <input id="set-email-notif" type="checkbox" ${s.emailNotifications ? "checked" : ""} />
              <span class="text-sm">Receive email updates for application & enrollment status changes</span>
            </label>
          </div>
          <div class="form-group">
            <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
              <input id="set-portal-alerts" type="checkbox" ${s.portalAlerts ? "checked" : ""} />
              <span class="text-sm">Show portal alerts for new resources and certificates</span>
            </label>
          </div>
          <hr style="border: none; border-top: 1px solid var(--border); margin: 20px 0;" />
          <h3 class="text-sm mb-2">Change Password (Optional)</h3>
          <div class="form-group">
            <label class="form-label" for="set-curr-pw">Current Password</label>
            <input id="set-curr-pw" type="password" class="input" placeholder="Leave blank to keep current password" />
          </div>
          <div class="form-group">
            <label class="form-label" for="set-new-pw">New Password</label>
            <input id="set-new-pw" type="password" class="input" placeholder="Minimum 6 characters" />
          </div>
          <button type="submit" class="btn btn-primary">Save Account Settings</button>
        </form>
      </div>
    `;
  }

  function renderDashboard() {
    const { user, stats } = dashData;
    const tabs = [
      { id: "overview", label: "Dashboard Overview" },
      { id: "profile", label: "My Profile" },
      { id: "explore-internships", label: "Explore Internships", count: allInternships.length },
      { id: "applications", label: "My Internship Applications", count: stats.internships.total },
      { id: "explore-courses", label: "Explore Courses", count: allCourses.length },
      { id: "enrollments", label: "My Course Enrollments", count: stats.courses.total },
      { id: "resources", label: "Learning Resources", count: dashData.learningResources.length },
      { id: "certificates", label: "Certificates", count: stats.courses.certificates },
      { id: "notifications", label: "Notifications", count: stats.unreadNotifications },
      { id: "settings", label: "Account Settings" }
    ];

    let bodyHtml = "";
    if (activeTab === "profile") bodyHtml = renderProfile();
    else if (activeTab === "explore-internships") bodyHtml = renderExploreInternships();
    else if (activeTab === "applications") bodyHtml = renderApplications();
    else if (activeTab === "explore-courses") bodyHtml = renderExploreCourses();
    else if (activeTab === "enrollments") bodyHtml = renderEnrollments();
    else if (activeTab === "resources") bodyHtml = renderResources();
    else if (activeTab === "certificates") bodyHtml = renderCertificates();
    else if (activeTab === "notifications") bodyHtml = renderNotifications();
    else if (activeTab === "settings") bodyHtml = renderSettings();
    else bodyHtml = renderOverview();

    root.innerHTML = `
      <div class="dashboard-shell">
        <aside class="sidebar" aria-label="Student Dashboard Navigation">
          <div class="sidebar-label">Student Portal</div>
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
            <button type="button" id="sidebar-logout-btn" class="sidebar-btn" style="color: var(--danger); margin-top: 6px; border-top: 1px solid var(--border); padding-top: 12px;">
              <span>Logout</span>
            </button>
          </div>
        </aside>

        <div>
          <div class="flex-between mb-2">
            <div>
              <h1 class="section-title" style="font-size: 1.55rem;">Welcome, ${GenXUI.escapeHtml(user.fullName)}</h1>
              <p class="section-subtitle">S.N.R.S. GENXERAAI Unified Student Account</p>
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
        renderDashboard();
      });
    });

    const sideLogout = document.getElementById("sidebar-logout-btn");
    if (sideLogout) {
      sideLogout.addEventListener("click", async () => {
        await GenXAPI.logout();
        window.location.href = "index.html";
      });
    }

    root.querySelectorAll("[data-player-id]").forEach((btn) => {
      btn.addEventListener("click", () => openCoursePlayer(btn.getAttribute("data-player-id")));
    });

    root.querySelectorAll("[data-cert-id]").forEach((btn) => {
      btn.addEventListener("click", () => openCertificateModal(btn.getAttribute("data-cert-id")));
    });

    root.querySelectorAll("[data-app-history-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const app = dashData.applications.find((a) => a.id === btn.getAttribute("data-app-history-id"));
        if (!app) return;
        const extra = `
          <div class="card" style="background: var(--bg); padding: 14px;">
            <p class="text-sm"><strong>Statement of Interest:</strong> ${GenXUI.escapeHtml(app.motivationAnswer)}</p>
            <p class="text-sm mb-0"><strong>Availability:</strong> ${GenXUI.escapeHtml(app.availabilityNote)}</p>
          </div>
        `;
        openHistoryModal(app.internship ? app.internship.title : "Application", app.status, app.history, extra);
      });
    });

    root.querySelectorAll("[data-enr-history-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const enr = dashData.enrollments.find((e) => e.id === btn.getAttribute("data-enr-history-id"));
        if (!enr) return;
        openHistoryModal(enr.course ? enr.course.title : "Enrollment", enr.status, enr.history);
      });
    });

    const profileForm = document.getElementById("profile-form");
    if (profileForm) {
      profileForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await GenXAPI.updateStudentProfile({
            fullName: document.getElementById("prof-name").value.trim(),
            mobile: document.getElementById("prof-mobile").value.trim(),
            location: document.getElementById("prof-location").value.trim(),
            graduationYear: Number(document.getElementById("prof-grad").value) || 2027,
            college: document.getElementById("prof-college").value.trim(),
            degree: document.getElementById("prof-degree").value.trim(),
            department: document.getElementById("prof-dept").value.trim(),
            skillsCsv: document.getElementById("prof-skills").value.trim(),
            resumeUrl: document.getElementById("prof-resume").value.trim(),
            githubUrl: document.getElementById("prof-github").value.trim(),
            linkedinUrl: document.getElementById("prof-linkedin").value.trim(),
            bio: document.getElementById("prof-bio").value.trim()
          });
          await loadAndRender();
          GenXUI.showToast("Student profile saved!");
        } catch (err) {
          GenXUI.showToast(err.message);
        }
      });
    }

    const markAllBtn = document.getElementById("mark-all-read-btn");
    if (markAllBtn) {
      markAllBtn.addEventListener("click", async () => {
        await GenXAPI.markAllNotificationsRead();
        await loadAndRender();
      });
    }

    root.querySelectorAll("[data-mark-read-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await GenXAPI.markNotificationRead(btn.getAttribute("data-mark-read-id"));
        await loadAndRender();
      });
    });

    const settingsForm = document.getElementById("account-settings-form");
    if (settingsForm) {
      settingsForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await GenXAPI.updateAccountSettings({
            emailNotifications: document.getElementById("set-email-notif").checked,
            portalAlerts: document.getElementById("set-portal-alerts").checked,
            currentPassword: document.getElementById("set-curr-pw").value,
            newPassword: document.getElementById("set-new-pw").value
          });
          await loadAndRender();
          GenXUI.showToast("Account settings updated.");
        } catch (err) {
          GenXUI.showToast(err.message);
        }
      });
    }
  }

  async function loadAndRender() {
    const me = await GenXAPI.fetchMe();
    GenXUI.renderNavbar("dashboard");
    if (!me || !me.user) {
      renderUnauthenticated();
      return;
    }
    if (GenXAPI.isAdmin(me.user)) {
      renderAdminNotice();
      return;
    }
    const [dash, ints, crss] = await Promise.all([
      GenXAPI.getStudentDashboard(),
      GenXAPI.getInternships(),
      GenXAPI.getCourses()
    ]);
    dashData = dash;
    allInternships = ints.internships || [];
    allCourses = crss.courses || [];
    renderDashboard();
  }

  await loadAndRender();
})();
