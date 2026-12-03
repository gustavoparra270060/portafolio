(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const override = new URLSearchParams(window.location.search).get("itsonId");
  const itsonId = /^\d{6}$/.test(override || "") ? override : CONFIG.itsonId;

  const list = document.getElementById("projects-list");
  const filters = document.getElementById("filters");
  const statusBox = document.getElementById("projects-status");

  let projects = [];
  let activeTech = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function safeUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }

  function initContent() {
    document.getElementById("hero-name").textContent = CONFIG.name;
    document.getElementById("hero-tagline").textContent = CONFIG.tagline;
    document.getElementById("brand-name").textContent = CONFIG.name;
    document.getElementById("footer-name").textContent = CONFIG.name;
    document.getElementById("year").textContent = new Date().getFullYear();

    const about = document.getElementById("about-text");
    CONFIG.about.forEach((text) => about.append(el("p", "", text)));

    document.querySelectorAll("[data-github]").forEach((a) => (a.href = CONFIG.github));
    const mail = document.getElementById("contact-mail");
    if (CONFIG.email) {
      mail.href = `mailto:${CONFIG.email}`;
      mail.hidden = false;
    }
  }

  function typeRoles(target, roles) {
    if (reduceMotion) {
      target.textContent = roles[0];
      return;
    }
    let word = 0;
    let letters = 0;
    let deleting = false;

    function tick() {
      const current = roles[word];
      letters += deleting ? -1 : 1;
      target.textContent = current.slice(0, letters);
      let delay = deleting ? 40 : 80;
      if (!deleting && letters === current.length) {
        deleting = true;
        delay = 1400;
      } else if (deleting && letters === 0) {
        deleting = false;
        word = (word + 1) % roles.length;
        delay = 300;
      }
      setTimeout(tick, delay);
    }
    tick();
  }

  function setupMenu() {
    const toggle = document.getElementById("menu-toggle");
    const nav = document.getElementById("nav");
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  function setupActiveLinks() {
    const links = document.querySelectorAll(".nav a[href^='#']");
    const map = new Map();
    links.forEach((link) => {
      const section = document.querySelector(link.getAttribute("href"));
      if (section) map.set(section, link);
    });
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          links.forEach((l) => l.removeAttribute("aria-current"));
          map.get(entry.target).setAttribute("aria-current", "true");
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    map.forEach((_, section) => observer.observe(section));
  }

  function setStatus(message, withRetry) {
    statusBox.replaceChildren();
    statusBox.hidden = !message;
    if (!message) return;
    statusBox.append(el("p", "", message));
    if (withRetry) {
      const button = el("button", "btn btn--ghost", "Reintentar");
      button.type = "button";
      button.addEventListener("click", loadProjects);
      statusBox.append(button);
    }
  }

  function renderSkeleton() {
    list.replaceChildren();
    filters.replaceChildren();
    for (let i = 0; i < 3; i++) {
      const li = el("li", "project-item");
      const card = el("div", "project project--skeleton");
      card.setAttribute("aria-hidden", "true");
      card.append(el("div", "skeleton skeleton--img"), el("div", "skeleton skeleton--line"), el("div", "skeleton skeleton--line short"));
      li.append(card);
      list.append(li);
    }
  }

  function createCard(project, index) {
    const item = el("li", "project-item");
    item.style.setProperty("--i", `${Math.min(index, 5) * 80}ms`);

    const card = el("article", "project");

    const media = el("div", "project__media");
    const imageUrl = project.images && project.images[0] ? safeUrl(project.images[0]) : null;
    const fallback = () => {
      media.replaceChildren(el("span", "project__initial", (project.title || "?").trim().charAt(0).toUpperCase()));
    };
    if (imageUrl) {
      const img = document.createElement("img");
      img.src = imageUrl;
      img.alt = `Vista del proyecto ${project.title}`;
      img.loading = "lazy";
      img.addEventListener("error", fallback);
      media.append(img);
    } else {
      fallback();
    }

    const body = el("div", "project__body");
    body.append(el("h3", "project__title", project.title), el("p", "project__desc", project.description));

    const tags = el("ul", "tags");
    tags.setAttribute("aria-label", "Tecnologías");
    (project.technologies || []).forEach((tech) => tags.append(el("li", "tag", tech)));
    body.append(tags);

    const repo = project.repository ? safeUrl(project.repository) : null;
    if (repo) {
      const link = el("a", "project__link", "Ver repositorio →");
      link.href = repo;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      body.append(link);
    }

    card.append(media, body);
    item.append(card);
    return item;
  }

  function renderFilters() {
    filters.replaceChildren();
    const techs = new Map();
    projects.forEach((p) =>
      (p.technologies || []).forEach((t) => {
        const key = t.toLowerCase();
        if (!techs.has(key)) techs.set(key, t);
      })
    );
    if (techs.size === 0) return;

    const make = (label, key) => {
      const li = el("li");
      const button = el("button", "chip", label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(activeTech === key));
      button.addEventListener("click", () => {
        activeTech = key;
        renderFilters();
        renderProjects();
      });
      li.append(button);
      filters.append(li);
    };

    make("Todos", null);
    [...techs.entries()].sort((a, b) => a[1].localeCompare(b[1])).forEach(([key, label]) => make(label, key));
  }

  function renderProjects() {
    const visible = activeTech
      ? projects.filter((p) => (p.technologies || []).some((t) => t.toLowerCase() === activeTech))
      : projects;

    list.replaceChildren(...visible.map(createCard));
    refreshEffects();
  }

  function refreshEffects() {
    if (window.AOS) window.AOS.refreshHard();
    if (window.VanillaTilt && !reduceMotion) {
      window.VanillaTilt.init(list.querySelectorAll(".project"), { max: 5, speed: 400, scale: 1.01 });
    }
  }

  function updateStats() {
    const techs = new Set();
    projects.forEach((p) => (p.technologies || []).forEach((t) => techs.add(t.toLowerCase())));
    document.getElementById("stat-projects").textContent = projects.length;
    document.getElementById("stat-tech").textContent = techs.size;
    document.getElementById("stat-repos").textContent = projects.filter((p) => p.repository).length;
  }

  async function loadProjects() {
    setStatus("");
    activeTech = null;
    renderSkeleton();
    try {
      projects = await getPublicProjects(itsonId);
      if (projects.length === 0) {
        list.replaceChildren();
        filters.replaceChildren();
        updateStats();
        setStatus("Todavía no hay proyectos publicados. Agrégalos desde el backoffice y aparecerán aquí.");
        return;
      }
      updateStats();
      renderFilters();
      renderProjects();
    } catch (error) {
      list.replaceChildren();
      setStatus(error.message, true);
    }
  }

  if (window.AOS) window.AOS.init({ duration: 700, once: true, offset: 60, disable: reduceMotion });

  initContent();
  typeRoles(document.getElementById("typed"), CONFIG.roles);
  setupMenu();
  setupActiveLinks();
  loadProjects();
})();