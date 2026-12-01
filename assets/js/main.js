/* TRESORA 3D preview — original animation. GSAP + ScrollTrigger (MIT) via CDN. */
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) document.documentElement.classList.add("reduced-motion");

  var isTouch =
    window.matchMedia("(hover: none), (pointer: coarse)").matches ||
    navigator.maxTouchPoints > 0;

  function splitLetters(el) {
    var text = (el.textContent || "").replace(/\s+/g, " ").trim();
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

  document.querySelectorAll("[data-split]").forEach(function (el) {
    splitLetters(el);
  });

  var heroTitle = document.querySelector(".hero-title");
  var heroLetters = heroTitle ? heroTitle.querySelectorAll(".letter") : [];
  var heroTilts = heroTitle ? heroTitle.querySelectorAll(".letter-tilt") : [];

  function start() {
    if (typeof gsap === "undefined") return;
    if (window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

    if (!reduce && typeof Lenis !== "undefined") {
      var lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(function (time) {
        lenis.raf(time * 1000);
      });
      gsap.ticker.lagSmoothing(0);
    }

    if (!reduce) {
      gsap.set(heroLetters, {
        yPercent: 110,
        rotateX: 80,
        rotateY: -18,
        z: -40,
        opacity: 0,
        transformOrigin: "50% 80%",
      });
      gsap.to(heroLetters, {
        yPercent: 0,
        rotateX: 0,
        rotateY: 0,
        z: 0,
        opacity: 1,
        duration: 1.15,
        ease: "power3.out",
        stagger: 0.055,
        delay: 0.12,
      });

      var lede = document.querySelectorAll(".hero-lede, .hero-sub, .hero-still");
      gsap.from(lede, {
        y: 24,
        opacity: 0,
        duration: 0.9,
        ease: "power2.out",
        stagger: 0.1,
        delay: 0.55,
      });

      document.querySelectorAll(".section-title, .story h2").forEach(function (heading) {
        var letters = heading.querySelectorAll(".letter");
        if (!letters.length) return;
        gsap.set(letters, { yPercent: 120, rotateX: 70, opacity: 0 });
        gsap.to(letters, {
          yPercent: 0,
          rotateX: 0,
          opacity: 1,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.04,
          scrollTrigger: { trigger: heading, start: "top 84%" },
        });
      });

      var wave = document.querySelector(".wave-word");
      if (wave && window.ScrollTrigger) {
        var waveLetters = wave.querySelectorAll(".letter");
        gsap.set(waveLetters, { y: 90, rotateX: 90, rotateY: -20, opacity: 0, z: -30 });
        gsap.to(waveLetters, {
          y: 0,
          rotateX: 0,
          rotateY: 0,
          z: 0,
          opacity: 1,
          ease: "none",
          stagger: { each: 0.08, from: "start" },
          scrollTrigger: {
            trigger: ".wave-section",
            start: "top 85%",
            end: "center 45%",
            scrub: 0.7,
          },
        });
        gsap.to(waveLetters, {
          y: function (i) { return i % 2 === 0 ? -18 : 16; },
          rotateY: function (i) { return i % 2 === 0 ? 12 : -14; },
          ease: "none",
          stagger: { each: 0.06 },
          scrollTrigger: {
            trigger: ".wave-section",
            start: "center 45%",
            end: "bottom top",
            scrub: 0.7,
          },
        });
      }

      gsap.from(".card", {
        y: 36,
        opacity: 0,
        duration: 0.7,
        ease: "power2.out",
        stagger: 0.08,
        scrollTrigger: { trigger: ".grid", start: "top 82%" },
      });
    }

    setupMouse();
    setupCards();
  }

  function setupMouse() {
    if (!heroTilts.length) return;
    var hero = document.querySelector(".hero");
    if (!hero) return;

    if (reduce) return;

    if (isTouch) {
      heroTilts.forEach(function (el, i) {
        gsap.to(el, {
          y: i % 2 === 0 ? -6 : 6,
          rotateY: i % 2 === 0 ? 6 : -6,
          rotateX: 3,
          duration: 2.4 + (i % 5) * 0.2,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
          delay: i * 0.08,
        });
      });
      return;
    }

    var tx = 0, ty = 0, mx = 0, my = 0, ticking = false;
    var count = heroTilts.length;

    hero.addEventListener("mousemove", function (e) {
      var r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    hero.addEventListener("mouseleave", function () {
      tx = 0;
      ty = 0;
    });

    function tick() {
      mx += (tx - mx) * 0.08;
      my += (ty - my) * 0.08;
      for (var i = 0; i < count; i++) {
        var depth = i - (count - 1) / 2;
        var rotY = mx * (10 + depth * 1.4);
        var rotX = -my * (7 + Math.abs(depth) * 0.45);
        var z = mx * depth * 10;
        var x = mx * depth * 2.2;
        heroTilts[i].style.transform =
          "translate3d(" + x + "px, 0, " + z + "px) rotateX(" + rotX + "deg) rotateY(" + rotY + "deg)";
      }
      requestAnimationFrame(tick);
    }
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(tick);
    }
  }

  function setupCards() {
    var cards = document.querySelectorAll(".card");
    cards.forEach(function (card) {
      if (reduce || isTouch) return;
      card.addEventListener("mousemove", function (e) {
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform =
          "perspective(900px) rotateY(" + (x * 10) + "deg) rotateX(" + (-y * 8) + "deg) translateZ(8px)";
      });
      card.addEventListener("mouseleave", function () {
        card.style.transform = "perspective(900px) rotateY(0deg) rotateX(0deg) translateZ(0)";
      });
    });
  }

  var ready = Promise.resolve();
  if (document.fonts && document.fonts.ready) ready = document.fonts.ready;
  ready.then(function () {
    requestAnimationFrame(start);
  }).catch(function () {
    start();
  });
})();
