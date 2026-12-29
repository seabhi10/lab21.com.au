(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var form = document.getElementById("enquiry-form");
  var home = document.getElementById("enquiry-home");
  var dialog = document.getElementById("enquiry-dialog");
  var dialogSlot = document.getElementById("enquiry-dialog-slot");
  var success = document.getElementById("enquiry-success");
  var started = document.getElementById("enquiry-started");
  var pageField = document.getElementById("enquiry-page");
  var lastOpener = null;
  var sending = false;

  if (started) started.value = String(Date.now());
  if (pageField) pageField.value = window.location.href.split("#")[0] + "#enquire";

  function endpoint() {
    return (form && (form.getAttribute("data-endpoint") || form.getAttribute("action"))) || "";
  }

  function setMenu(open) {
    var nav = document.getElementById("site-nav");
    var toggle = document.querySelector(".menu-toggle");
    if (!nav || !toggle) return;
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function moveForm(target) {
    if (form && target && form.parentNode !== target) target.appendChild(form);
    if (success && target && success.parentNode !== target) target.appendChild(success);
  }

  function openDialog(opener, service) {
    if (!dialog || !form) return;
    lastOpener = opener || lastOpener;
    moveForm(dialogSlot);
    if (service) {
      var radio = form.querySelector('input[name="service"][value="' + service + '"]');
      if (radio) radio.checked = true;
    }
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    var first = form.querySelector("input, textarea, button");
    if (first) first.focus();
    if (history.replaceState) history.replaceState(null, "", "#enquire");
  }

  function closeDialog() {
    if (!dialog) return;
    if (dialog.open) dialog.close();
    moveForm(home);
    if (lastOpener && typeof lastOpener.focus === "function") lastOpener.focus();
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

  document.querySelectorAll("#site-nav a").forEach(function (link) {
    link.addEventListener("click", function () { setMenu(false); });
  });

  var closeBtn = document.querySelector(".dialog-close");
  if (closeBtn) closeBtn.addEventListener("click", closeDialog);
  if (dialog) {
    dialog.addEventListener("close", function () {
      moveForm(home);
      if (lastOpener && typeof lastOpener.focus === "function") lastOpener.focus();
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) closeDialog();
    });
  }

  if (window.location.hash === "#enquire") {
    openDialog(document.querySelector("[data-enquire]"));
  }

  var typeToggle = document.getElementById("type-toggle");
  var typeSample = document.getElementById("type-sample");
  if (typeToggle && typeSample) {
    typeToggle.addEventListener("click", function () {
      var pressed = typeToggle.getAttribute("aria-pressed") === "true";
      typeToggle.setAttribute("aria-pressed", pressed ? "false" : "true");
      typeToggle.textContent = pressed ? "Show body sample" : "Show heading sample";
      typeSample.textContent = pressed
        ? "Websites for small businesses."
        : "Lab21 designs websites that explain what you do.";
      typeSample.style.fontFamily = pressed ? "var(--serif)" : "var(--sans)";
    });
  }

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

  document.querySelectorAll("[data-demo-state]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var state = btn.getAttribute("data-demo-state");
      var pressed = btn.getAttribute("aria-pressed") === "true";
      document.querySelectorAll("[data-demo-state]").forEach(function (other) {
        other.setAttribute("aria-pressed", "false");
      });
      document.querySelectorAll("#state-list li").forEach(function (item) {
        item.classList.remove("is-shown");
      });
      if (!pressed) {
        btn.setAttribute("aria-pressed", "true");
        var row = document.querySelector('#state-list li[data-state="' + state + '"]');
        if (row) row.classList.add("is-shown");
      }
    });
  });

  var steps = document.querySelectorAll(".process-list li");
  var nums = document.querySelectorAll(".process-nums li");
  if (steps.length && nums.length && "IntersectionObserver" in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var index = Array.prototype.indexOf.call(steps, entry.target);
        nums.forEach(function (num, i) {
          num.classList.toggle("is-active", i === index);
        });
      });
    }, { rootMargin: "-35% 0px -45% 0px", threshold: 0.2 });
    steps.forEach(function (step) { observer.observe(step); });
  }

  if (!reduceMotion) {
    var progress = document.querySelector(".scroll-progress");
    if (progress) {
      window.addEventListener("scroll", function () {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        var ratio = max > 0 ? window.scrollY / max : 0;
        progress.style.transform = "scaleX(" + Math.min(1, Math.max(0, ratio)) + ")";
      }, { passive: true });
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
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
      if (message) input.setAttribute("aria-describedby", "error-" + name);
    }
  }

  function validate() {
    var errors = {};
    var name = form.elements.name.value.trim();
    var email = form.elements.email.value.trim();
    var message = form.elements.message.value.trim();
    var service = form.querySelector('input[name="service"]:checked');
    if (!name) errors.name = "Enter your name.";
    else if (name.length > 100) errors.name = "Use 100 characters or fewer.";
    if (!email) errors.email = "Enter your email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) errors.email = "Enter an email address Lab21 can reply to.";
    if (!service) errors.service = "Choose what you need.";
    if (!message) errors.message = "Tell Lab21 a little about the website.";
    else if (message.length < 10) errors.message = "Use at least 10 characters.";
    else if (message.length > 3000) errors.message = "Use 3000 characters or fewer.";
    ["name", "email", "business", "website", "service", "message"].forEach(function (key) {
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
        website: form.elements.website.value.trim(),
        service: (form.querySelector('input[name="service"]:checked') || {}).value || "",
        message: form.elements.message.value.trim(),
        company_website_confirm: form.elements.company_website_confirm.value,
        started_at: Number(form.elements.started_at.value || Date.now()),
        page: form.elements.page.value
      };
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload)
      }).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          return { response: response, data: data };
        });
      }).then(function (result) {
        if (result.response.ok && result.data && result.data.ok) {
          form.hidden = true;
          success.hidden = false;
          success.focus();
          return;
        }
        if (result.response.status === 400 && result.data && result.data.errors) {
          Object.keys(result.data.errors).forEach(function (key) {
            fieldError(key, result.data.errors[key]);
          });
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
  }
})();
