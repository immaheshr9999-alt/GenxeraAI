(async function () {
  GenXUI.renderNavbar("internships");
  GenXUI.renderFooter();
  GenXContact.WhatsAppChatWidget.init();
  GenXContact.ContactDetails.renderEnquiryStrip("internships-enquiry-section", {
    title: "Internship Programme Enquiry",
    subtitle: "Have questions about eligibility, duration, or internship tracks? Contact our coordinators.",
    waMessage: window.GenXContactConfig.WHATSAPP_ENQUIRY_OPTIONS[0].message
  });

  const grid = document.getElementById("internships-grid");
  const paginationEl = document.getElementById("internships-pagination");
  const searchEl = document.getElementById("intern-search");
  const catEl = document.getElementById("intern-category-filter");
  const modeEl = document.getElementById("intern-mode-filter");
  const durEl = document.getElementById("intern-duration-filter");
  const sortEl = document.getElementById("intern-sort");

  const backdrop = document.getElementById("intern-modal-backdrop");
  const modalTitle = document.getElementById("intern-modal-title");
  const modalBody = document.getElementById("intern-modal-body");
  const modalClose = document.getElementById("intern-modal-close");

  let internships = [];
  let applications = [];
  let currentUser = null;
  let currentProfile = null;
  let currentPage = 1;
  const PAGE_SIZE = 6;

  function closeModal() {
    backdrop.classList.remove("open");
  }

  modalClose.addEventListener("click", closeModal);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  async function loadData() {
    grid.innerHTML = `<div class="card"><p class="muted mb-0">Loading internship programs...</p></div>`;
    const me = await GenXAPI.fetchMe();
    currentUser = me ? me.user : null;
    currentProfile = me ? me.profile : null;
    GenXUI.renderNavbar("internships");

    const res = await GenXAPI.getInternships();
    internships = res.internships || [];

    if (GenXAPI.isStudent(currentUser)) {
      const dash = await GenXAPI.getStudentDashboard();
      applications = dash.applications || [];
    } else {
      applications = [];
    }
    renderInternships();
  }

  function renderInternships() {
    const query = searchEl.value.trim().toLowerCase();
    const category = catEl.value;
    const mode = modeEl.value;
    const dur = durEl.value;
    const sortBy = sortEl.value;

    let filtered = internships.filter((item) => {
      const techText = (item.technologiesCovered || []).join(" ").toLowerCase();
      const matchesQuery =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.shortDescription.toLowerCase().includes(query) ||
        techText.includes(query);
      const matchesCat = category === "all" || item.category === category;
      const matchesMode = mode === "all" || item.mode.toLowerCase().includes(mode.toLowerCase());
      const matchesDur = dur === "all" || item.duration.toLowerCase().includes(dur.toLowerCase());
      return matchesQuery && matchesCat && matchesMode && matchesDur;
    });

    if (sortBy === "latest") {
      filtered = [...filtered].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    if (!pageItems.length) {
      grid.innerHTML = `<div class="card" style="grid-column: 1 / -1;"><p class="muted mb-0">No internship programs match your filters.</p></div>`;
      paginationEl.innerHTML = "";
      return;
    }

    grid.innerHTML = pageItems
      .map((item) => {
        const existingApp = applications.find((a) => a.internshipId === item.id);
        const isClosed = item.availabilityStatus !== "Applications Open";

        let applyBtn = `<button type="button" class="btn btn-primary btn-sm" data-apply-id="${item.id}" ${isClosed ? "disabled" : ""}>
          ${isClosed ? "Closed" : "Apply Now"}
        </button>`;

        if (existingApp) {
          applyBtn = `
            ${GenXUI.formatStatusBadge(existingApp.status)}
            <a href="dashboard.html?tab=applications" class="btn btn-secondary btn-sm">Track</a>
          `;
        } else if (GenXAPI.isAdmin(currentUser)) {
          applyBtn = `<a href="admin.html?tab=internships" class="btn btn-secondary btn-sm">Manage</a>`;
        }

        return `
          <article class="card card-hover" style="display: flex; flex-direction: column; justify-content: space-between;">
            <div>
              <div class="flex-between">
                <span class="badge badge-purple">${GenXUI.escapeHtml(item.category)}</span>
                <span class="badge ${isClosed ? "badge-danger" : "badge-success"}">${GenXUI.escapeHtml(item.availabilityStatus)}</span>
              </div>
              <h2 class="mt-2 mb-1" style="font-size: 1.15rem;">${GenXUI.escapeHtml(item.title)}</h2>
              <p class="muted text-sm">${GenXUI.escapeHtml(item.shortDescription)}</p>
              <div class="flex-wrap mt-2">
                ${(item.technologiesCovered || []).map((t) => `<span class="badge badge-neutral">${GenXUI.escapeHtml(t)}</span>`).join("")}
              </div>
              <div class="text-xs subtle mt-2" style="display: grid; gap: 3px;">
                <span><strong>Duration:</strong> ${GenXUI.escapeHtml(item.duration)}</span>
                <span><strong>Mode:</strong> ${GenXUI.escapeHtml(item.mode)}</span>
                <span><strong>Eligibility:</strong> ${GenXUI.escapeHtml(item.eligibility)}</span>
              </div>
            </div>

            <div>
              ${GenXUI.renderPricingBlock(item.pricing)}
              <div class="flex-between mt-3" style="padding-top: 12px; border-top: 1px solid var(--border);">
                <a href="internship-details.html?id=${encodeURIComponent(item.id)}" class="btn btn-ghost btn-sm">View Details</a>
                <div class="flex-wrap">${applyBtn}</div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    // Pagination controls
    if (totalPages > 1) {
      let pagesHtml = `<button type="button" class="btn btn-secondary btn-sm" data-page="${currentPage - 1}" ${currentPage === 1 ? "disabled" : ""}>Prev</button>`;
      for (let p = 1; p <= totalPages; p++) {
        pagesHtml += `<button type="button" class="btn ${p === currentPage ? "btn-primary" : "btn-secondary"} btn-sm" data-page="${p}">${p}</button>`;
      }
      pagesHtml += `<button type="button" class="btn btn-secondary btn-sm" data-page="${currentPage + 1}" ${currentPage === totalPages ? "disabled" : ""}>Next</button>`;
      paginationEl.innerHTML = pagesHtml;
    } else {
      paginationEl.innerHTML = "";
    }
  }

  function openApplyModal(internshipId) {
    const role = internships.find((i) => i.id === internshipId);
    if (!role) return;

    if (!currentUser) {
      window.location.href = GenXUI.buildAuthRedirectUrl("internships.html", "apply", role.id);
      return;
    }
    if (!GenXAPI.isStudent(currentUser)) {
      GenXUI.showToast("Only student accounts can submit internship applications.");
      return;
    }

    const existingApp = applications.find((a) => a.internshipId === role.id);
    if (existingApp) {
      GenXUI.showToast("You have already applied for this internship.");
      return;
    }

    modalTitle.textContent = `Apply: ${role.title}`;
    modalBody.innerHTML = `
      <div class="banner">
        <span class="text-sm">
          Applying with your unified student account: <strong>${GenXUI.escapeHtml(currentUser.fullName)}</strong> (${GenXUI.escapeHtml(currentUser.email)}).
        </span>
      </div>
      ${GenXUI.renderPricingBlock(role.pricing)}
      <form id="internship-apply-form" class="mt-3">
        <div class="form-group">
          <label class="form-label" for="app-skills">Skills *</label>
          <input id="app-skills" type="text" class="input" required value="${GenXUI.escapeHtml((currentProfile && currentProfile.skillsCsv) || "")}" placeholder="e.g., Python, Java, React, SQL" />
        </div>
        <div class="form-group">
          <label class="form-label" for="app-exp">Previous Experience (Optional)</label>
          <input id="app-exp" type="text" class="input" placeholder="Projects, hackathons, or prior internships (optional)" />
        </div>
        <div class="form-group">
          <label class="form-label" for="app-motivation">Statement of Interest / Why This Track? *</label>
          <textarea id="app-motivation" class="textarea" rows="3" required placeholder="Describe why you want to join this internship track..."></textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="app-msg">Additional Message (Optional)</label>
          <input id="app-msg" type="text" class="input" placeholder="Any extra note for the team (optional)" />
        </div>
        <div class="form-group">
          <label class="form-label" for="app-availability">Availability & Preferred Start *</label>
          <input id="app-availability" type="text" class="input" required placeholder="e.g., 20 hrs/week, available immediately" />
        </div>
        <div class="form-group">
          <label class="form-label" for="app-resume">Resume / Portfolio Link (Optional override)</label>
          <input id="app-resume" type="url" class="input" placeholder="Leave blank to use link from My Profile (never sent via WhatsApp)" />
        </div>
        <div class="form-group">
          <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer;" class="text-xs muted">
            <input id="app-consent" type="checkbox" required style="margin-top:2px;" />
            <span>I consent to share my submitted application details with S.N.R.S. GENXERAAI via WhatsApp (+91 9392643272).</span>
          </label>
        </div>
        <div class="flex-between mt-3">
          <span class="text-xs subtle">Deadline: ${GenXUI.escapeHtml(role.applyDeadline)}</span>
          <button type="submit" class="btn btn-primary">Submit Application</button>
        </div>
      </form>
    `;
    backdrop.classList.add("open");

    document.getElementById("internship-apply-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await GenXAPI.submitInternshipApplication({
          internshipId: role.id,
          skills: document.getElementById("app-skills").value.trim(),
          previousExperience: document.getElementById("app-exp").value.trim(),
          motivationAnswer: document.getElementById("app-motivation").value.trim(),
          additionalMessage: document.getElementById("app-msg").value.trim(),
          availabilityNote: document.getElementById("app-availability").value.trim(),
          resumeOverrideUrl: document.getElementById("app-resume").value.trim()
        });
        await loadData();
        const waMsg = window.GenXContactConfig.buildInternshipWhatsAppMessage({
          student: res.application.student,
          profile: res.application.studentProfile,
          internship: res.application.internship,
          application: res.application
        });
        modalTitle.textContent = "Internship Application Saved";
        modalBody.innerHTML = GenXContact.renderWhatsAppHandoffHtml({
          heading: "Application Saved!",
          statusText: `${role.title} (Status: ${res.application.status})`,
          messageText: waMsg,
          dashboardHref: "dashboard.html?tab=applications",
          dashboardLabel: "Track in Dashboard"
        });
        GenXContact.bindWhatsAppHandoffActions(modalBody, waMsg, true);
        GenXUI.showToast(`Application saved for ${role.title}!`);
      } catch (err) {
        GenXUI.showToast(err.message);
      }
    });
  }

  grid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-apply-id]");
    if (btn) openApplyModal(btn.getAttribute("data-apply-id"));
  });

  paginationEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-page]");
    if (!btn || btn.disabled) return;
    currentPage = Number(btn.getAttribute("data-page")) || 1;
    renderInternships();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  [searchEl, catEl, modeEl, durEl, sortEl].forEach((el) => {
    el.addEventListener("input", () => {
      currentPage = 1;
      renderInternships();
    });
    el.addEventListener("change", () => {
      currentPage = 1;
      renderInternships();
    });
  });

  await loadData();

  const params = new URLSearchParams(window.location.search);
  if (params.get("action") === "apply" && params.get("id")) {
    openApplyModal(params.get("id"));
  }
})();
