(function () {
  document.documentElement.classList.add("js");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var form = document.getElementById("enquiry-form");
  var home = document.getElementById("enquiry-home");
  var dialog = document.getElementById("enquiry-dialog");
  var dialogSlot = document.getElementById("enquiry-dialog-slot");
  var success = document.getElementById("enquiry-success");
  var pageField = document.getElementById("enquiry-page");
  var lastOpener = null;
  var sending = false;

  if (form) form.noValidate = true;
  if (pageField) pageField.value = window.location.href.split("#")[0] + "#enquire";

  function syncPhoneRequirement() {
    if (!form || !form.elements.phone) return;
    var service = form.querySelector('input[name="service"]:checked');
    var optional = !!(service && service.value === "Privacy request");
    form.elements.phone.required = !optional;
    var label = document.querySelector('label[for="enquiry-phone"]');
    if (label) label.textContent = optional ? "Phone number" : "Phone number (required)";
    if (optional && !form.elements.phone.value.trim()) fieldError("phone", "");
  }

  syncPhoneRequirement();

  function endpoint() {
    return (form && (form.getAttribute("data-endpoint") || form.getAttribute("action"))) || "";
  }

  function isVisible(el) {
    if (!el) return false;
    var style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }

  function visibleEnquire(preferred) {
    if (preferred && isVisible(preferred)) return preferred;
    var nodes = document.querySelectorAll("[data-enquire]");
    for (var i = 0; i < nodes.length; i += 1) {
      if (isVisible(nodes[i])) return nodes[i];
    }
    return preferred || nodes[0] || null;
  }

  function setMenu(open) {
    var nav = document.getElementById("site-nav");
    var toggle = document.querySelector(".menu-toggle");
    if (!nav || !toggle) return;
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.textContent = open ? "Close" : "Menu";
  }

  function moveForm(target) {
    if (form && target && form.parentNode !== target) target.appendChild(form);
    if (success && target && success.parentNode !== target) target.appendChild(success);
  }

  function focusName() {
    var name = document.getElementById("enquiry-name");
    if (name) name.focus();
  }

  function openDialog(opener, service) {
    if (!dialog || !form) return;
    lastOpener = opener || lastOpener;
    moveForm(dialogSlot);
    if (service) {
      var radio = form.querySelector('input[name="service"][value="' + service + '"]');
      if (radio) radio.checked = true;
    }
    syncPhoneRequirement();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    focusName();
    if (history.replaceState) history.replaceState(null, "", "#enquire");
  }

  function closeDialog() {
    if (!dialog) return;
    if (dialog.open) dialog.close();
    moveForm(home);
    var target = visibleEnquire(lastOpener);
    if (target && typeof target.focus === "function") target.focus();
  }

  document.querySelectorAll("[data-enquire]").forEach(function (el) {
    el.addEventListener("click", function (event) {
      if (!dialog || !form) return;
      event.preventDefault();
      setMenu(false);
      openDialog(el, el.getAttribute("data-service"));
    });
  });

  var menuToggle = document.querySelector(".menu-toggle");
  if (menuToggle) {
    menuToggle.addEventListener("click", function () {
      var open = menuToggle.getAttribute("aria-expanded") !== "true";
      setMenu(open);
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (!menuToggle || menuToggle.getAttribute("aria-expanded") !== "true") return;
    setMenu(false);
    menuToggle.focus();
  });

  document.querySelectorAll("#site-nav a").forEach(function (link) {
    link.addEventListener("click", function () { setMenu(false); });
  });

  var closeBtn = document.querySelector(".dialog-close");
  if (closeBtn) closeBtn.addEventListener("click", closeDialog);
  if (dialog) {
    dialog.addEventListener("close", function () {
      moveForm(home);
      var target = visibleEnquire(lastOpener);
      if (target && typeof target.focus === "function") target.focus();
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) closeDialog();
    });
  }

  function openEnquireFromHash() {
    if (window.location.hash !== "#enquire" && window.location.hash !== "#contact") return;
    openDialog(visibleEnquire(document.querySelector("[data-enquire]")));
    focusName();
  }

  if (document.readyState === "complete") openEnquireFromHash();
  else window.addEventListener("load", openEnquireFromHash);
  window.addEventListener("hashchange", openEnquireFromHash);

  document.querySelectorAll(".colour-swatch").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".colour-swatch").forEach(function (other) {
        other.setAttribute("aria-pressed", other === btn ? "true" : "false");
      });
      var role = document.getElementById("colour-role");
      if (role) role.textContent = btn.getAttribute("data-role") || "";
    });
  });

  document.querySelectorAll("[data-layout]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var mode = btn.getAttribute("data-layout");
      var demo = document.getElementById("layout-demo");
      if (demo) demo.setAttribute("data-mode", mode);
      document.querySelectorAll("[data-layout]").forEach(function (other) {
        other.setAttribute("aria-pressed", other === btn ? "true" : "false");
      });
    });
  });

  var stateSample = document.getElementById("state-sample");
  var stateLabel = document.getElementById("state-label");
  var stateCopy = {
    rest: "Enquire",
    hover: "Enquire",
    focus: "Enquire",
    sending: "Sending…",
    sent: "Sent"
  };
  document.querySelectorAll("[data-demo-state]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var state = btn.getAttribute("data-demo-state");
      document.querySelectorAll("[data-demo-state]").forEach(function (other) {
        other.setAttribute("aria-pressed", other === btn ? "true" : "false");
      });
      if (!stateSample) return;
      stateSample.className = "enquire state-sample" + (state === "rest" ? "" : " is-" + state);
      stateSample.textContent = stateCopy[state] || "Enquire";
      if (stateLabel) stateLabel.textContent = btn.textContent;
    });
  });

  var marquee = document.querySelector(".marquee");
  var pauseBtn = document.querySelector(".marquee-pause");
  if (pauseBtn && marquee) {
    if (reduceMotion) {
      pauseBtn.hidden = true;
    } else {
      pauseBtn.addEventListener("click", function () {
        var paused = !marquee.classList.contains("is-paused");
        pauseBtn.textContent = paused ? "Play" : "Pause";
        marquee.classList.toggle("is-paused", paused);
      });
    }
  }

  function fieldError(name, message) {
    var error = document.getElementById("error-" + name);
    var input = form.querySelector("[name='" + name + "']");
    if (error) {
      error.hidden = !message;
      error.textContent = message || "";
    }
    if (input) {
      if (message) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "error-" + name);
      } else {
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
      }
    }
  }

  function normalizeWebsite(value) {
    var website = String(value || "").trim();
    if (!website) return "";
    if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(website)) return website;
    return "https://" + website.replace(/^\/\//, "");
  }

  function isAllowedWebsite(value) {
    try {
      var url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch (error) {
      return false;
    }
  }

  function isValidPhone(value) {
    if (typeof value !== "string") return false;
    var phone = value.trim();
    if (!phone || phone.length > 30) return false;
    if (!/^\+?[0-9 ().\-\u00A0]+$/.test(phone)) return false;
    var digits = phone.replace(/\D/g, "");
    return digits.length >= 8 && digits.length <= 15;
  }

  function validate() {
    var errors = {};
    var name = form.elements.name.value.trim();
    var email = form.elements.email.value.trim();
    var phoneInput = form.elements.phone;
    var phone = phoneInput ? phoneInput.value.trim() : "";
    var message = form.elements.message.value.trim();
    var service = form.querySelector('input[name="service"]:checked');
    if (!name) errors.name = "Enter your name.";
    else if (name.length > 100) errors.name = "Use 100 characters or fewer.";
    if (!email) errors.email = "Enter your email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) errors.email = "Enter an email address Lab21 can reply to.";
    if (phoneInput) {
      var phoneOptional = !!(service && service.value === "Privacy request");
      if (!phone) {
        if (!phoneOptional) errors.phone = "Enter your phone number.";
      } else if (!isValidPhone(phoneInput.value)) {
        errors.phone = "Enter a phone number Lab21 can call.";
      }
    }
    if (!service) errors.service = "Choose what you need.";
    if (!message) errors.message = "Tell Lab21 a little about the website.";
    else if (message.length < 10) errors.message = "Use at least 10 characters.";
    else if (message.length > 3000) errors.message = "Use 3000 characters or fewer.";
    var website = normalizeWebsite(form.elements.website.value);
    if (website && !isAllowedWebsite(website)) errors.website = "Use a website address that starts with http:// or https://.";
    ["name", "email", "phone", "business", "website", "service", "message"].forEach(function (key) {
      fieldError(key, errors[key] || "");
    });
    return errors;
  }

  function showAlert(text) {
    var alert = document.getElementById("form-alert");
    if (!alert) return;
    alert.hidden = false;
    alert.setAttribute("role", "alert");
    alert.innerHTML = text;
  }

  function clearAlert() {
    var alert = document.getElementById("form-alert");
    if (!alert) return;
    alert.hidden = true;
    alert.textContent = "";
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      if (!window.fetch) return;
      event.preventDefault();
      if (sending) return;
      clearAlert();
      var errors = validate();
      var keys = Object.keys(errors);
      var summary = document.getElementById("form-summary");
      if (keys.length) {
        if (summary) {
          summary.hidden = false;
          summary.textContent = "Please check the highlighted fields.";
        }
        var first = form.querySelector("[aria-invalid='true']");
        if (first) first.focus();
        return;
      }
      if (summary) summary.hidden = true;
      var url = endpoint();
      if (!url) {
        showAlert("Sorry, that did not send. Please try again in a moment.");
        return;
      }
      sending = true;
      form.setAttribute("aria-busy", "true");
      var submit = form.querySelector("[type='submit']");
      if (submit) {
        submit.disabled = true;
        submit.textContent = "Sending…";
      }
      var payload = {
        name: form.elements.name.value.trim(),
        email: form.elements.email.value.trim(),
        business: form.elements.business.value.trim(),
        website: normalizeWebsite(form.elements.website.value),
        service: (form.querySelector('input[name="service"]:checked') || {}).value || "",
        message: form.elements.message.value.trim(),
        company_website_confirm: form.elements.company_website_confirm.value,
        page: form.elements.page.value
      };
      if (form.elements.phone) {
        payload.phone = form.elements.phone.value.trim();
        payload.form_version = "2";
      }
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload)
      }).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          return { response: response, data: data };
        });
      }).then(function (result) {
        if (result.response.ok && result.data && result.data.ok === true) {
          var reply = document.getElementById("enquiry-success-reply");
          if (reply) {
            reply.textContent = form.elements.phone && form.elements.phone.value.trim()
              ? "Lab21 will reply by email or phone."
              : "Lab21 will reply by email.";
          }
          form.hidden = true;
          success.hidden = false;
          success.focus();
          return;
        }
        if (result.response.status === 400 && result.data && result.data.errors) {
          var unmatched = [];
          Object.keys(result.data.errors).forEach(function (key) {
            var message = result.data.errors[key];
            var field = form.querySelector("[name='" + key + "']");
            var errorNode = document.getElementById("error-" + key);
            if (field && errorNode) fieldError(key, message);
            else unmatched.push(message);
          });
          if (unmatched.length) {
            var alert = document.getElementById("form-alert");
            if (alert) {
              alert.hidden = false;
              alert.setAttribute("role", "alert");
              alert.textContent = unmatched.join(" ");
            }
          }
          var firstInvalid = form.querySelector("[aria-invalid='true']");
          if (firstInvalid) firstInvalid.focus();
          return;
        }
        if (result.response.status === 429) {
          showAlert("Too many attempts. Please wait a little and try again.");
          return;
        }
        showAlert('Sorry, that did not send. Please try again in a moment. You can also <a href="https://x.com/bstretweetz">Follow on X</a>.');
      }).catch(function () {
        showAlert('Sorry, that did not send. Please try again in a moment. You can also <a href="https://x.com/bstretweetz">Follow on X</a>.');
      }).finally(function () {
        sending = false;
        form.removeAttribute("aria-busy");
        if (submit) {
          submit.disabled = false;
          submit.textContent = "Send enquiry";
        }
      });
    });

    form.addEventListener("input", function (event) {
      var name = event.target && event.target.name;
      if (name && event.target.getAttribute("aria-invalid") === "true") validate();
    });
    form.addEventListener("change", function (event) {
      if (event.target && event.target.name === "service") syncPhoneRequirement();
    });
  }
})();
