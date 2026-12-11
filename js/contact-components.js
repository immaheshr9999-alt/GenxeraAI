/**
 * Reusable ContactDetails & WhatsAppChatWidget UI Components
 */
(function (global) {
  function esc(str) {
    return window.GenXUI
      ? window.GenXUI.escapeHtml(str)
      : String(str || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const WHATSAPP_SVG = `
    <svg viewBox="0 0 32 32" width="22" height="22" fill="currentColor" aria-hidden="true">
      <path d="M16.01 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.26.6 4.46 1.72 6.4L3.1 28.8l6.58-1.73a12.74 12.74 0 0 0 6.33 1.67h.01c7.06 0 12.79-5.74 12.79-12.8 0-3.42-1.33-6.64-3.75-9.06A12.72 12.72 0 0 0 16.01 3.2zm7.44 18.18c-.31.88-1.82 1.68-2.52 1.78-.64.1-1.46.14-2.36-.15-.55-.17-1.26-.41-2.16-.8-3.8-1.64-6.28-5.48-6.47-5.74-.19-.26-1.55-2.06-1.55-3.93 0-1.87.98-2.79 1.33-3.17.35-.38.76-.48 1.01-.48h.73c.24 0 .56-.09.88.67.31.76 1.08 2.63 1.18 2.82.1.19.16.41.03.67-.13.26-.19.41-.38.64-.19.22-.4.5-.57.67-.19.19-.39.4-.17.78.22.38.98 1.62 2.11 2.62 1.45 1.29 2.67 1.69 3.05 1.88.38.19.6.16.82-.1.22-.26.95-1.11 1.2-1.49.25-.38.5-.32.85-.19.35.13 2.22 1.05 2.6 1.24.38.19.63.28.73.44.09.16.09.91-.22 1.79z"/>
    </svg>
  `;

  function getContactCardsHtml() {
    const cfg = window.GenXContactConfig;
    return `
      <div class="grid grid-2 contact-cards-grid">
        ${cfg.CONTACTS.map((c) => {
          const waHref = cfg.buildWhatsAppUrl(c.waNumber, c.waDirectMessage);
          return `
            <article class="card contact-card">
              <div class="flex-between">
                <span class="badge badge-primary">Official Contact</span>
                <span class="text-xs subtle">${esc(cfg.COMPANY_INFO.name)}</span>
              </div>
              <h3 class="mt-2 mb-1" style="font-size: 1.2rem;">${esc(c.name)}</h3>
              <p class="text-xs subtle mb-2">${esc(c.role)}</p>
              <div class="contact-phone-row">
                <span class="text-xs subtle">Phone:</span>
                <a href="${esc(c.telHref)}" class="contact-phone-link" aria-label="Call ${esc(c.name)} at ${esc(c.phoneDisplay)}">
                  ${esc(c.phoneDisplay)}
                </a>
              </div>
              <div class="flex-wrap mt-3">
                <a href="${esc(c.telHref)}" class="btn btn-navy btn-sm" aria-label="Call Now ${esc(c.name)}">
                  Call Now
                </a>
                <a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm" aria-label="Chat on WhatsApp with ${esc(c.name)}">
                  ${WHATSAPP_SVG}
                  <span>WhatsApp</span>
                </a>
              </div>
            </article>
          `;
        }).join("")}
      </div>
    `;
  }

  function getEnquiryStripHtml(options = {}) {
    const cfg = window.GenXContactConfig;
    const title = options.title || "Need Help or Have an Enquiry?";
    const subtitle =
      options.subtitle ||
      "Connect directly with our official S.N.R.S. GENXERAAI team by phone or WhatsApp.";
    const waHref = cfg.buildWhatsAppUrl(
      cfg.PRIMARY_WHATSAPP.number,
      options.waMessage || cfg.PRIMARY_WHATSAPP.defaultMessage
    );

    return `
      <div class="card enquiry-strip">
        <div class="enquiry-strip-main">
          <div>
            <span class="badge badge-primary">${esc(cfg.COMPANY_INFO.name)} Support</span>
            <h3 class="mt-1 mb-1" style="font-size: 1.1rem;">${esc(title)}</h3>
            <p class="muted text-sm mb-2">${esc(subtitle)}</p>
            <div class="enquiry-contacts-list">
              ${cfg.CONTACTS.map((c) => `
                <div class="enquiry-contact-item">
                  <strong>${esc(c.name)}</strong> –
                  <a href="${esc(c.telHref)}" class="contact-phone-link" aria-label="Call ${esc(c.name)} at ${esc(c.phoneDisplay)}">${esc(c.phoneDisplay)}</a>
                </div>
              `).join("")}
            </div>
          </div>
          <div class="flex-wrap">
            <a href="${esc(cfg.CONTACTS[0].telHref)}" class="btn btn-secondary btn-sm" aria-label="Call ${esc(cfg.CONTACTS[0].name)}">
              Call ${esc(cfg.CONTACTS[0].name)}
            </a>
            <a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm" aria-label="WhatsApp Enquiry with S.N.R.S. GENXERAAI">
              ${WHATSAPP_SVG}
              <span>WhatsApp Enquiry</span>
            </a>
          </div>
        </div>
      </div>
    `;
  }

  const ContactDetails = {
    getContactCardsHtml,
    getEnquiryStripHtml,
    renderContactCards(target) {
      const el = typeof target === "string" ? document.getElementById(target) : target;
      if (el) el.innerHTML = getContactCardsHtml();
    },
    renderEnquiryStrip(target, options) {
      const el = typeof target === "string" ? document.getElementById(target) : target;
      if (el) el.innerHTML = getEnquiryStripHtml(options);
    }
  };

  const WhatsAppChatWidget = {
    init() {
      if (document.getElementById("gx-wa-widget")) return;
      const cfg = window.GenXContactConfig;
      const defaultHref = cfg.buildWhatsAppUrl(
        cfg.PRIMARY_WHATSAPP.number,
        cfg.PRIMARY_WHATSAPP.defaultMessage
      );

      const wrapper = document.createElement("div");
      wrapper.id = "gx-wa-widget";
      wrapper.className = "wa-widget";
      wrapper.innerHTML = `
        <div id="gx-wa-panel" class="wa-panel" role="dialog" aria-label="S.N.R.S. GENXERAAI WhatsApp Enquiry" aria-hidden="true">
          <div class="wa-panel-header">
            <div>
              <strong style="font-size: 0.95rem; display: block;">S.N.R.S. GENXERAAI</strong>
              <span style="font-size: 0.74rem; opacity: 0.9;">WhatsApp Enquiry • ${esc(cfg.PRIMARY_WHATSAPP.display)}</span>
            </div>
            <button type="button" id="gx-wa-close" class="wa-close-btn" aria-label="Close WhatsApp enquiry menu">×</button>
          </div>
          <div class="wa-panel-body">
            <p class="text-xs muted mb-2">
              Select a topic below to start a direct WhatsApp chat with our team (opens WhatsApp with a pre-filled message):
            </p>
            <div class="wa-options-list">
              ${cfg.WHATSAPP_ENQUIRY_OPTIONS.map((opt) => {
                const href = cfg.buildWhatsAppUrl(cfg.PRIMARY_WHATSAPP.number, opt.message);
                return `
                  <a href="${esc(href)}" target="_blank" rel="noopener noreferrer" class="wa-option-btn" aria-label="${esc(opt.label)} on WhatsApp">
                    <span>${esc(opt.label)}</span>
                    <span aria-hidden="true">→</span>
                  </a>
                `;
              }).join("")}
            </div>
            <a href="${esc(defaultHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-block btn-sm mt-2" aria-label="Start WhatsApp Chat with S.N.R.S. GENXERAAI">
              ${WHATSAPP_SVG}
              <span>Open WhatsApp Chat</span>
            </a>
            <div class="wa-panel-contacts text-xs subtle mt-2">
              ${cfg.CONTACTS.map((c) => `<div>${esc(c.name)} – <a href="${esc(c.telHref)}" style="text-decoration:underline;">${esc(c.phoneDisplay)}</a></div>`).join("")}
            </div>
          </div>
        </div>

        <button type="button" id="gx-wa-fab" class="wa-fab" aria-expanded="false" aria-controls="gx-wa-panel" aria-label="Open WhatsApp Enquiry Widget for S.N.R.S. GENXERAAI">
          ${WHATSAPP_SVG}
          <span class="wa-fab-label">WhatsApp</span>
        </button>
      `;

      document.body.appendChild(wrapper);

      const fab = document.getElementById("gx-wa-fab");
      const panel = document.getElementById("gx-wa-panel");
      const closeBtn = document.getElementById("gx-wa-close");

      function setOpen(isOpen) {
        panel.classList.toggle("open", isOpen);
        panel.setAttribute("aria-hidden", String(!isOpen));
        fab.setAttribute("aria-expanded", String(isOpen));
      }

      fab.addEventListener("click", () => {
        setOpen(!panel.classList.contains("open"));
      });
      closeBtn.addEventListener("click", () => setOpen(false));
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && panel.classList.contains("open")) {
          setOpen(false);
        }
      });
    }
  };

  function renderWhatsAppHandoffHtml({ heading, statusText, messageText, dashboardHref, dashboardLabel }) {
    const cfg = window.GenXContactConfig;
    const waUrl = cfg.buildWhatsAppUrl(cfg.PRIMARY_WHATSAPP.number, messageText);
    return `
      <div class="banner banner-success">
        <span><strong>${esc(heading || "Submission Saved!")}</strong> ${esc(statusText || "")}</span>
        ${dashboardHref ? `<a href="${esc(dashboardHref)}" class="btn btn-success btn-sm">${esc(dashboardLabel || "Track in Dashboard")}</a>` : ""}
      </div>

      <div class="banner banner-warning">
        <span class="text-sm">
          <strong>Next Step — Send via WhatsApp:</strong> Clicking below opens WhatsApp (Web or App) with your complete details pre-filled for <strong>${esc(cfg.PRIMARY_WHATSAPP.display)}</strong>.
          <strong>Please review the message in WhatsApp and press Send to deliver it.</strong> Opening WhatsApp does not send automatically.
        </span>
      </div>

      <div class="card mb-2" style="background: var(--bg); padding: 14px;">
        <div class="flex-between mb-1">
          <strong class="text-xs" style="color: var(--navy);">Pre-filled WhatsApp Message Preview</strong>
          <button type="button" class="btn btn-ghost btn-sm" data-copy-wa-msg>Copy Text</button>
        </div>
        <pre data-wa-preview style="margin: 0; white-space: pre-wrap; word-break: break-word; font-family: var(--font-sans); font-size: 0.8rem; color: var(--text-muted); max-height: 220px; overflow-y: auto;">${esc(messageText)}</pre>
      </div>

      <div class="flex-wrap mb-3">
        <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp" data-open-wa-handoff aria-label="Open WhatsApp with pre-filled submission details">
          ${WHATSAPP_SVG}
          <span>Open WhatsApp & Press Send</span>
        </a>
      </div>

      ${getEnquiryStripHtml({
        title: "Fallback Contact Options",
        subtitle: "Your submission is safely stored in our database. If WhatsApp cannot be opened on your device, contact our team directly:"
      })}
    `;
  }

  function bindWhatsAppHandoffActions(container, messageText, autoPrompt = true) {
    if (!container) return;
    const copyBtn = container.querySelector("[data-copy-wa-msg]");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(messageText);
          if (window.GenXUI) window.GenXUI.showToast("WhatsApp message copied to clipboard.");
        } catch {
          if (window.GenXUI) window.GenXUI.showToast("Select and copy the message preview above.");
        }
      });
    }
    if (autoPrompt) {
      const waLink = container.querySelector("[data-open-wa-handoff]");
      if (waLink) {
        const proceed = window.confirm(
          "Your submission has been saved in the S.N.R.S. GENXERAAI portal.\n\nOpen WhatsApp now with your pre-filled details? Remember to press Send inside WhatsApp to deliver the message."
        );
        if (proceed) {
          const opened = window.open(waLink.href, "_blank", "noopener,noreferrer");
          if (!opened && window.GenXUI) {
            window.GenXUI.showToast("Popup blocked — click 'Open WhatsApp & Press Send' below.");
          }
        }
      }
    }
  }

  global.GenXContact = {
    ContactDetails,
    WhatsAppChatWidget,
    WHATSAPP_SVG,
    renderWhatsAppHandoffHtml,
    bindWhatsAppHandoffActions
  };
})(window);

