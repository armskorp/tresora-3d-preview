/* TRESORA 3D preview — tasteful accent motion only. */
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) document.documentElement.classList.add("reduced-motion");
  var isTouch =
    window.matchMedia("(hover: none), (pointer: coarse)").matches ||
    navigator.maxTouchPoints > 0;

  function splitLetters(el) {
    var text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return [];
    el.setAttribute("aria-label", text);
    el.textContent = "";
    var words = text.split(" ");
    words.forEach(function (word, wi) {
      var wordEl = document.createElement("span");
      wordEl.className = "word";
      wordEl.setAttribute("aria-hidden", "true");
      Array.prototype.forEach.call(word, function (ch) {
        var mask = document.createElement("span");
        mask.className = "char-mask";
        var tilt = document.createElement("span");
        tilt.className = "letter-tilt";
        var letter = document.createElement("span");
        letter.className = "letter";
        letter.textContent = ch;
        tilt.appendChild(letter);
        mask.appendChild(tilt);
        wordEl.appendChild(mask);
      });
      el.appendChild(wordEl);
      if (wi < words.length - 1) {
        var space = document.createElement("span");
        space.className = "word-space";
        space.setAttribute("aria-hidden", "true");
        space.innerHTML = "&nbsp;";
        el.appendChild(space);
      }
    });
    return el.querySelectorAll(".letter");
  }

  document.querySelectorAll("[data-split]").forEach(splitLetters);

  var header = document.querySelector("[data-header]");
  var menuBtn = document.querySelector("[data-menu]");
  var searchBtn = document.querySelector("[data-search-toggle]");
  if (header) {
    var onScroll = function () {
      header.classList.toggle("is-scrolled", window.scrollY > 20);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }
  if (menuBtn && header) {
    menuBtn.addEventListener("click", function () {
      var open = header.classList.toggle("is-open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      header.classList.remove("is-searching");
    });
  }
  if (searchBtn && header) {
    searchBtn.addEventListener("click", function () {
      header.classList.toggle("is-searching");
      header.classList.remove("is-open");
      var input = header.querySelector(".search input");
      if (header.classList.contains("is-searching") && input) input.focus();
    });
  }

  /* Slideshow */
  var hero = document.querySelector("[data-hero]");
  var slides = hero ? Array.prototype.slice.call(hero.querySelectorAll(".slide")) : [];
  var dots = hero ? Array.prototype.slice.call(hero.querySelectorAll(".dot")) : [];
  var pauseBtn = hero ? hero.querySelector("[data-pause]") : null;
  var index = 0;
  var timer = null;
  var paused = false;
  var DURATION = 5000;

  function animateTitle(slide) {
    if (reduce || typeof gsap === "undefined") return;
    var letters = slide.querySelectorAll(".slide-title .letter");
    if (!letters.length) return;
    gsap.fromTo(
      letters,
      { yPercent: 110, rotateX: 70, opacity: 0 },
      { yPercent: 0, rotateX: 0, opacity: 1, duration: 0.7, ease: "power3.out", stagger: 0.03 }
    );
  }

  function goTo(next, manual) {
    if (!slides.length) return;
    var prev = index;
    index = (next + slides.length) % slides.length;
    slides.forEach(function (s, i) {
      s.classList.toggle("is-active", i === index);
    });
    dots.forEach(function (d, i) {
      d.removeAttribute("aria-current");
      d.classList.toggle("is-done", i < index);
      if (i === index) d.setAttribute("aria-current", "true");
    });
    if (index !== prev || manual) animateTitle(slides[index]);
    restartTimer();
  }

  function restartTimer() {
    if (timer) clearInterval(timer);
    timer = null;
    if (reduce || paused || slides.length < 2) return;
    timer = setInterval(function () { goTo(index + 1); }, DURATION);
  }

  if (hero && slides.length) {
    dots.forEach(function (d, i) {
      d.addEventListener("click", function () { goTo(i, true); });
    });
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        paused = !paused;
        hero.classList.toggle("is-paused", paused);
        pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
        pauseBtn.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
        if (paused) { if (timer) clearInterval(timer); timer = null; }
        else restartTimer();
      });
    }
    animateTitle(slides[0]);
    restartTimer();
  }

  /* Subtle mouse-follow on the active hero heading */
  (function () {
    if (reduce || isTouch || !hero) return;
    var mx = 0, my = 0, tx = 0, ty = 0;
    hero.addEventListener("mousemove", function (e) {
      var r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    hero.addEventListener("mouseleave", function () { tx = 0; ty = 0; });
    function tick() {
      mx += (tx - mx) * 0.08;
      my += (ty - my) * 0.08;
      var active = hero.querySelector(".slide.is-active .slide-title");
      var tilts = active ? active.querySelectorAll(".letter-tilt") : [];
      var n = tilts.length;
      for (var i = 0; i < n; i++) {
        var depth = i - (n - 1) / 2;
        var rotY = mx * (5 + depth * 0.35);
        var rotX = -my * 4;
        var z = mx * depth * 3;
        tilts[i].style.transform =
          "translateZ(" + z + "px) rotateX(" + rotX + "deg) rotateY(" + rotY + "deg)";
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })();

  /* Section heading reveal */
  function startScrollAnim() {
    if (reduce || typeof gsap === "undefined") return;
    if (window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
    document.querySelectorAll(".zhead h2, .reviews h2, .news h2").forEach(function (heading) {
      var letters = heading.querySelectorAll(".letter");
      if (!letters.length) return;
      gsap.set(letters, { yPercent: 110, rotateX: 65, opacity: 0 });
      gsap.to(letters, {
        yPercent: 0,
        rotateX: 0,
        opacity: 1,
        duration: 0.75,
        ease: "power3.out",
        stagger: 0.035,
        scrollTrigger: { trigger: heading, start: "top 86%" },
      });
    });
  }

  var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  ready.then(function () { requestAnimationFrame(startScrollAnim); }).catch(startScrollAnim);

  /* Gentle 3D tilt on product cards */
  if (!reduce && !isTouch) {
    document.querySelectorAll(".card").forEach(function (card) {
      card.addEventListener("mousemove", function (e) {
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform =
          "perspective(900px) rotateY(" + x * 5 + "deg) rotateX(" + -y * 4 + "deg)";
      });
      card.addEventListener("mouseleave", function () {
        card.style.transform = "perspective(900px) rotateY(0deg) rotateX(0deg)";
      });
    });
  }
})();
