/**
 * Shared corporate UI, official S.N.R.S. GENXERAAI branding, pricing renderer, and footer.
 */
(function (global) {
  function getInitials(name) {
    if (!name) return "SG";
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("");
  }

  function showToast(message) {
    let toast = document.getElementById("gx-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "gx-toast";
      toast.className = "toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.remove("show");
    }, 3200);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInr(num) {
    return "₹" + Number(num || 0).toLocaleString("en-IN");
  }

  /**
   * Single-source-of-truth pricing block renderer.
   * Reads pricing resolved by the backend without hardcoding figures in components.
   */
  function renderPricingBlock(pricing) {
    if (!pricing) return "";
    const orig = formatInr(pricing.originalPrice);
    const finalAmt = formatInr(pricing.finalPrice);
    const saved = formatInr(pricing.savings);

    if (pricing.offerActive && pricing.savings > 0) {
      return `
        <div class="price-box">
          <div class="price-row">
            <div class="price-figures">
              <span class="price-original">${orig}</span>
              <span class="price-offer">${finalAmt}</span>
            </div>
            <div class="price-tags">
              <span class="offer-pill">${escapeHtml(pricing.offerLabel || "SPECIAL OFFER")}</span>
              <span class="save-pill">You Save ${saved}</span>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="price-box">
        <div class="price-row">
          <div class="price-figures">
            <span class="price-offer">${finalAmt}</span>
          </div>
          <span class="badge badge-neutral">Program Fee</span>
        </div>
      </div>
    `;
  }

  function buildAuthRedirectUrl(targetPage, action, itemId) {
    const params = new URLSearchParams();
    if (targetPage) params.set("redirect", targetPage);
    if (action) params.set("action", action);
    if (itemId) params.set("id", itemId);
    return "auth.html?" + params.toString();
  }

  function renderNavbar(activePage) {
    const header = document.getElementById("gx-navbar");
    if (!header) return;

    const user = GenXAPI.getCachedUser();
    const isAdmin = GenXAPI.isAdmin(user);

    const links = [
      { id: "home", label: "Home", href: "index.html" },
      { id: "internships", label: "Internships", href: "internships.html" },
      { id: "courses", label: "Courses", href: "courses.html" },
      { id: "about", label: "About Us", href: "about.html" },
      { id: "contact", label: "Contact", href: "contact.html" }
    ];

    if (user) {
      links.push(
        isAdmin
          ? { id: "admin", label: "Admin Portal", href: "admin.html" }
          : { id: "dashboard", label: "Student Dashboard", href: "dashboard.html" }
      );
    }

    const navLinksHtml = links
      .map(
        (l) =>
          `<a class="nav-link ${activePage === l.id ? "active" : ""}" href="${l.href}">${l.label}</a>`
      )
      .join("");

    let rightHtml = "";
    if (user) {
      const portalHref = isAdmin ? "admin.html" : "dashboard.html";
      rightHtml = `
        <a href="${portalHref}" class="user-pill" title="Open Portal">
          <span class="user-avatar">${escapeHtml(getInitials(user.fullName))}</span>
          <span>${escapeHtml(user.fullName)}</span>
          ${isAdmin ? `<span class="badge badge-navy">Admin</span>` : ""}
        </a>
        <button type="button" class="btn btn-ghost btn-sm" id="gx-logout-btn">Logout</button>
      `;
    } else {
      rightHtml = `
        <a href="auth.html" class="btn btn-secondary btn-sm">Login</a>
        <a href="auth.html?mode=register" class="btn btn-primary btn-sm">Register</a>
      `;
    }

    if (!document.querySelector('link[rel="icon"]')) {
      const link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/jpeg";
      link.href = "assets/logo.jpg";
      document.head.appendChild(link);
    }

    header.innerHTML = `
      <div class="container navbar-inner">
        <a href="index.html" class="brand" aria-label="S.N.R.S. GENXERAAI Home">
          <img src="assets/logo.jpg" alt="S.N.R.S. GENXERAAI Official Logo" class="brand-logo" />
          <div class="brand-text-group">
            <span class="brand-name">S.N.R.S. GENXERAAI</span>
            <span class="brand-tagline">Where Curiosity Meets Clarity</span>
          </div>
        </a>

        <nav class="nav-links" aria-label="Primary Navigation">
          ${navLinksHtml}
        </nav>

        <div class="nav-actions">
          ${rightHtml}
        </div>

        <button type="button" id="gx-mobile-toggle" class="mobile-menu-btn" aria-expanded="false" aria-label="Toggle Menu">
          Menu
        </button>
      </div>
      <div id="gx-mobile-drawer" class="mobile-drawer">
        ${navLinksHtml}
        <div class="flex-wrap mt-1">${rightHtml}</div>
      </div>
    `;

    const mobileBtn = document.getElementById("gx-mobile-toggle");
    const drawer = document.getElementById("gx-mobile-drawer");
    if (mobileBtn && drawer) {
      mobileBtn.addEventListener("click", () => {
        const open = drawer.classList.toggle("open");
        mobileBtn.setAttribute("aria-expanded", String(open));
      });
    }

    header.querySelectorAll("#gx-logout-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await GenXAPI.logout();
        showToast("Logged out successfully.");
        setTimeout(() => {
          if (activePage === "dashboard" || activePage === "admin") {
            window.location.href = "index.html";
          } else {
            window.location.reload();
          }
        }, 300);
      });
    });
  }

  function renderFooter() {
    const footer = document.getElementById("gx-footer");
    if (!footer) return;
    const cfg = window.GenXContactConfig;
    const contactsHtml = cfg
      ? cfg.CONTACTS.map((c) => {
          const waHref = cfg.buildWhatsAppUrl(c.waNumber, c.waDirectMessage);
          return `
            <div style="margin-top: 6px;">
              <strong style="color: #e2e8f0;">${escapeHtml(c.name)}</strong> –
              <a href="${escapeHtml(c.telHref)}" style="color: #93c5fd;" aria-label="Call ${escapeHtml(c.name)}">${escapeHtml(c.phoneDisplay)}</a>
              <span style="color:#64748b;">•</span>
              <a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" style="color: #4ade80;" aria-label="WhatsApp ${escapeHtml(c.name)}">WhatsApp</a>
            </div>
          `;
        }).join("")
      : "";

    footer.className = "footer";
    footer.innerHTML = `
      <div class="container footer-grid">
        <div>
          <div style="display: flex; align-items: center; gap: 10px;">
            <img src="assets/logo.jpg" alt="S.N.R.S. GENXERAAI Official Logo" class="footer-logo" />
            <div>
              <strong style="color: #fff; font-family: var(--font-heading); font-size: 1rem;">S.N.R.S. GENXERAAI</strong>
              <p class="text-xs mb-0" style="color: #94a3b8;">Where Curiosity Meets Clarity</p>
            </div>
          </div>
          <p class="text-xs mt-2" style="color: #94a3b8;">Official Internship & Technical Courses Portal</p>
          <p class="text-xs mt-1">Website: <a href="https://www.genxeraai.com" target="_blank" rel="noopener">www.genxeraai.com</a></p>
          <div class="text-xs mt-2">${contactsHtml}</div>
        </div>
        <div>
          <strong style="color: #fff; font-size: 0.85rem;">Offerings</strong>
          <div style="display: grid; gap: 6px; margin-top: 8px;" class="text-xs">
            <a href="internships.html">Internship Programs</a>
            <a href="courses.html">Technical Courses</a>
            <a href="about.html">About S.N.R.S. GENXERAAI</a>
            <a href="contact.html">Contact Us</a>
          </div>
        </div>
        <div>
          <strong style="color: #fff; font-size: 0.85rem;">Portals</strong>
          <div style="display: grid; gap: 6px; margin-top: 8px;" class="text-xs">
            <a href="auth.html">Student Login</a>
            <a href="auth.html?mode=register">Student Registration</a>
            <a href="dashboard.html">Unified Student Dashboard</a>
            <a href="admin-login.html">Admin Login</a>
          </div>
        </div>
      </div>
    `;
  }

  function formatStatusBadge(status) {
    const map = {
      // Internship Application Statuses
      "Applied": { label: "Applied", cls: "badge-neutral" },
      "Under Review": { label: "Under Review", cls: "badge-primary" },
      "Shortlisted": { label: "Shortlisted", cls: "badge-purple" },
      "Selected": { label: "Selected", cls: "badge-success" },
      "Rejected": { label: "Rejected", cls: "badge-danger" },
      // Course Enrollment Statuses
      "Enrollment Submitted": { label: "Enrollment Submitted", cls: "badge-neutral" },
      "Approved": { label: "Approved", cls: "badge-primary" },
      "Active": { label: "Active", cls: "badge-primary" },
      "Completed": { label: "Completed", cls: "badge-success" },
      "Cancelled": { label: "Cancelled", cls: "badge-danger" },
      // Generic
      "published": { label: "Published", cls: "badge-success" },
      "unpublished": { label: "Unpublished", cls: "badge-warning" },
      "issued": { label: "Issued", cls: "badge-success" },
      "revoked": { label: "Revoked", cls: "badge-danger" }
    };
    const info = map[status] || { label: status, cls: "badge-neutral" };
    return `<span class="badge ${info.cls}">${escapeHtml(info.label)}</span>`;
  }

  global.GenXUI = {
    renderNavbar,
    renderFooter,
    showToast,
    escapeHtml,
    getInitials,
    formatInr,
    renderPricingBlock,
    buildAuthRedirectUrl,
    formatStatusBadge
  };
})(window);
