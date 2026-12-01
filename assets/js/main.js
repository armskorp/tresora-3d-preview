/* TRESORA 3D preview — big slow flip-in + cursor-repel letters. */
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) document.documentElement.classList.add("reduced-motion");

  var REPEL_RADIUS = 150;

  function repelOffset(px, py, cx, cy, randAngle, randScale, radius) {
    radius = radius == null ? REPEL_RADIUS : radius;
    var dx = cx - px;
    var dy = cy - py;
    var dist = Math.hypot(dx, dy) || 0.001;
    if (dist >= radius) {
      return { x: 0, y: 0, z: 0, rotateX: 0, rotateZ: 0, force: 0 };
    }
    var force = 1 - dist / radius;
    var ux = dx / dist;
    var uy = dy / dist;
    var mix = 0.4;
    var rax = Math.cos(randAngle);
    var ray = Math.sin(randAngle);
    ux = ux * (1 - mix) + rax * mix;
    uy = uy * (1 - mix) + ray * mix;
    var len = Math.hypot(ux, uy) || 1;
    ux /= len;
    uy /= len;
    var mag = (40 + 90 * force) * (randScale || 1);
    return {
      x: ux * mag,
      y: uy * mag - 50 * force,
      z: 60 * force,
      rotateX: (uy > 0 ? 1 : -1) * 25 * force,
      rotateZ: ux * 40 * force,
      force: force,
    };
  }

  // Exposed for a logic check in Node; unused on the page.
  window.__tresoraRepel = repelOffset;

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

  /* Cursor / touch: letters near the pointer jump and scatter, then spring back. */
  function enableLetterPlay(root) {
    if (reduce || typeof gsap === "undefined" || !root) return;
    var tilts = Array.prototype.slice.call(root.querySelectorAll(".letter-tilt"));
    if (!tilts.length) return;

    var rand = tilts.map(function () {
      return { a: Math.random() * Math.PI * 2, s: 0.75 + Math.random() * 0.5 };
    });
    var quick = tilts.map(function (el) {
      return {
        x: gsap.quickTo(el, "x", { duration: 0.3, ease: "power3.out" }),
        y: gsap.quickTo(el, "y", { duration: 0.3, ease: "power3.out" }),
        z: gsap.quickTo(el, "z", { duration: 0.3, ease: "power3.out" }),
        rx: gsap.quickTo(el, "rotateX", { duration: 0.3, ease: "power3.out" }),
        rz: gsap.quickTo(el, "rotateZ", { duration: 0.3, ease: "power3.out" }),
      };
    });
    var exploding = false;
    var down = null;

    function apply(px, py) {
      if (exploding) return;
      tilts.forEach(function (el, i) {
        var r = el.getBoundingClientRect();
        var off = repelOffset(
          px,
          py,
          r.left + r.width / 2,
          r.top + r.height / 2,
          rand[i].a,
          rand[i].s,
          REPEL_RADIUS
        );
        quick[i].x(off.x);
        quick[i].y(off.y);
        quick[i].z(off.z);
        quick[i].rx(off.rotateX);
        quick[i].rz(off.rotateZ);
      });
    }

    function rest() {
      if (exploding) return;
      tilts.forEach(function (el) {
        gsap.killTweensOf(el, "x,y,z,rotateX,rotateZ");
        gsap.to(el, {
          x: 0,
          y: 0,
          z: 0,
          rotateX: 0,
          rotateZ: 0,
          duration: 1.2,
          ease: "elastic.out(1, 0.45)",
        });
      });
    }

    function explode() {
      if (exploding) return;
      exploding = true;
      var left = tilts.length;
      tilts.forEach(function (el) {
        var ang = Math.random() * Math.PI * 2;
        var mag = 120 + Math.random() * 160;
        gsap.killTweensOf(el, "x,y,z,rotateX,rotateZ");
        gsap.to(el, {
          x: Math.cos(ang) * mag,
          y: Math.sin(ang) * mag,
          z: 40 + Math.random() * 80,
          rotateX: (Math.random() - 0.5) * 80,
          rotateZ: (Math.random() - 0.5) * 220,
          duration: 0.55,
          ease: "power3.out",
          onComplete: function () {
            gsap.to(el, {
              x: 0,
              y: 0,
              z: 0,
              rotateX: 0,
              rotateZ: 0,
              duration: 1.25,
              ease: "elastic.out(1, 0.4)",
              onComplete: function () {
                left -= 1;
                if (left <= 0) exploding = false;
              },
            });
          },
        });
      });
    }

    function onUp(e) {
      if (!down) return;
      var moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (moved < 10) explode();
      else rest();
    }
    function onWinMove(e) {
      if (down) apply(e.clientX, e.clientY);
    }
    root.addEventListener("pointerdown", function (e) {
      down = { x: e.clientX, y: e.clientY, id: e.pointerId };
      apply(e.clientX, e.clientY);
      if (e.pointerType !== "mouse") {
        window.addEventListener("pointermove", onWinMove, { passive: true });
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      }
    });
    root.addEventListener("pointermove", function (e) {
      if (e.pointerType === "mouse" || down) apply(e.clientX, e.clientY);
    });
    root.addEventListener("pointerup", function (e) {
      if (e.pointerType === "mouse") onUp(e);
    });
    root.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse") {
        down = null;
        rest();
      }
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
  var DURATION = 6500;

  function animateTitle(slide) {
    if (reduce || typeof gsap === "undefined") return;
    var letters = slide.querySelectorAll(".slide-title .letter");
    if (!letters.length) return;
    gsap.killTweensOf(letters);
    gsap.fromTo(
      letters,
      { yPercent: 120, rotateX: 90, rotateY: -28, z: -80, opacity: 0 },
      {
        yPercent: 0,
        rotateX: 0,
        rotateY: 0,
        z: 0,
        opacity: 1,
        duration: 1.05,
        ease: "power3.out",
        stagger: 0.06,
      }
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
    timer = setInterval(function () {
      goTo(index + 1);
    }, DURATION);
  }

  if (hero && slides.length) {
    dots.forEach(function (d, i) {
      d.addEventListener("click", function (e) {
        e.stopPropagation();
        goTo(i, true);
      });
    });
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        paused = !paused;
        hero.classList.toggle("is-paused", paused);
        pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
        pauseBtn.setAttribute("aria-label", paused ? "Play slideshow" : "Pause slideshow");
        if (paused) {
          if (timer) clearInterval(timer);
          timer = null;
        } else restartTimer();
      });
    }
    animateTitle(slides[0]);
    restartTimer();
  }

  document.querySelectorAll(".slide-title, [data-play]").forEach(enableLetterPlay);

  /* Section headings and the huge word band — slow 3D flip scrubbed to scroll */
  function startScrollAnim() {
    if (reduce || typeof gsap === "undefined") return;
    if (window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

    document.querySelectorAll(".zhead h2, .promo h2").forEach(function (heading) {
      var letters = heading.querySelectorAll(".letter");
      if (!letters.length) return;
      gsap.set(letters, { yPercent: 80, rotateX: 90, rotateY: -24, z: -60, opacity: 0 });
      gsap.to(letters, {
        yPercent: 0,
        rotateX: 0,
        rotateY: 0,
        z: 0,
        opacity: 1,
        ease: "none",
        stagger: 0.06,
        scrollTrigger: {
          trigger: heading,
          start: "top 88%",
          end: "top 42%",
          scrub: 1.1,
        },
      });
    });

    var wave = document.querySelector(".wave-word");
    if (wave && window.ScrollTrigger) {
      var waveLetters = wave.querySelectorAll(".letter");
      if (waveLetters.length) {
        gsap.set(waveLetters, { rotateX: 90, rotateY: -20, y: 80, z: -50, opacity: 0 });
        gsap.to(waveLetters, {
          rotateX: 0,
          rotateY: 0,
          y: 0,
          z: 0,
          opacity: 1,
          ease: "none",
          stagger: { each: 0.08, from: "start" },
          scrollTrigger: {
            trigger: ".word-band",
            start: "top 80%",
            end: "center 45%",
            scrub: 1.1,
          },
        });
        gsap.to(waveLetters, {
          y: function (i) {
            return i % 2 === 0 ? -28 : 24;
          },
          rotateY: function (i) {
            return i % 2 === 0 ? 16 : -18;
          },
          rotateZ: function (i) {
            return i % 2 === 0 ? -6 : 8;
          },
          z: function (i) {
            return i % 2 === 0 ? 40 : -20;
          },
          ease: "none",
          stagger: { each: 0.06 },
          scrollTrigger: {
            trigger: ".word-band",
            start: "center 45%",
            end: "bottom top",
            scrub: 1.1,
          },
        });
      }
    }
  }

  var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  ready
    .then(function () {
      requestAnimationFrame(startScrollAnim);
    })
    .catch(startScrollAnim);

  /* Gentle 3D tilt on product cards */
  var isCoarse = window.matchMedia("(hover: none), (pointer: coarse)").matches;
  if (!reduce && !isCoarse) {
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
