(function () {
  "use strict";
  document.documentElement.classList.add("js");

  var menuButton = document.querySelector(".menu-toggle");
  var nav = document.querySelector("#primary-nav");
  if (menuButton && nav) {
    menuButton.addEventListener("click", function () {
      var isOpen = nav.classList.toggle("is-open");
      menuButton.setAttribute("aria-expanded", String(isOpen));
      menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
    });
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        nav.classList.remove("is-open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", "Open navigation");
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.focus();
      }
    });
  }

  document.querySelectorAll("[data-year]").forEach(function (node) {
    node.textContent = String(new Date().getFullYear());
  });

  var revealItems = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var revealObserver = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -30px 0px" });
    revealItems.forEach(function (item) { revealObserver.observe(item); });
  } else {
    revealItems.forEach(function (item) { item.classList.add("in-view"); });
  }

  document.querySelectorAll("form.js-web3form").forEach(function (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;

      var submit = form.querySelector('button[type="submit"]');
      var status = form.querySelector(".form-status");
      var originalLabel = submit ? submit.innerHTML : "";
      if (status) {
        status.className = "form-status is-visible";
        status.textContent = "Sending your report request securely…";
      }
      if (submit) {
        submit.disabled = true;
        submit.setAttribute("aria-busy", "true");
        submit.textContent = "Sending…";
      }

      try {
        var formData = new FormData(form);
        var payload = Object.fromEntries(formData.entries());
        var response = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(payload)
        });
        var result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "The enquiry could not be sent.");
        }
        if (status) {
          status.className = "form-status is-visible is-success";
          status.textContent = form.getAttribute("data-success-message") || "Thanks — your message has been sent to Vero Vin.";
        }
        form.reset();
      } catch (error) {
        if (status) {
          status.className = "form-status is-visible is-error";
          status.textContent = "Sorry, we couldn't send that just now. Please try again, or email verovinreports.organization@gmail.com.";
        }
      } finally {
        if (submit) {
          submit.disabled = false;
          submit.removeAttribute("aria-busy");
          submit.innerHTML = originalLabel;
        }
      }
    });
  });
})();