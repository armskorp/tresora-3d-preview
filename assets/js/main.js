/* TRESORA 3D preview — document-level letter scatter + unboxing view. */
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) document.documentElement.classList.add("reduced-motion");

  var REPEL_RADIUS = 150;
  var CARD_RADIUS = 70;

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
    if (radius < 100) mag *= 0.55;
    return {
      x: ux * mag,
      y: uy * mag - 50 * force * (radius < 100 ? 0.5 : 1),
      z: 60 * force,
      rotateX: (uy > 0 ? 1 : -1) * 25 * force,
      rotateZ: ux * 40 * force,
      force: force,
    };
  }

  window.__tresoraRepel = repelOffset;

  function splitLetters(el) {
    if (!el || el.getAttribute("data-split-done") === "1") return el ? el.querySelectorAll(".letter") : [];
    var text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return [];
    el.setAttribute("aria-label", text);
    el.setAttribute("data-split-done", "1");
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

  /* ---- Letter play: one document pointer listener, hit-test by box ---- */
  var playGroups = [];

  function isPlayable(group) {
    var slide = group.root.closest ? group.root.closest(".slide") : null;
    if (slide && !slide.classList.contains("is-active")) return false;
    if (document.querySelector(".unbox.is-open")) return false;
    var style = window.getComputedStyle(group.root);
    if (style.display === "none" || style.visibility === "hidden") return false;
    return true;
  }

  function registerPlay(root) {
    if (!root || typeof gsap === "undefined" || reduce) return;
    if (root.getAttribute("data-play-on") === "1") return;
    var tilts = Array.prototype.slice.call(root.querySelectorAll(".letter-tilt"));
    if (!tilts.length) return;
    root.setAttribute("data-play-on", "1");
    var isCard = root.classList.contains("card-title");
    var group = {
      root: root,
      tilts: tilts,
      radius: isCard ? CARD_RADIUS : REPEL_RADIUS,
      rand: tilts.map(function () {
        return { a: Math.random() * Math.PI * 2, s: 0.75 + Math.random() * 0.5 };
      }),
      quick: tilts.map(function (el) {
        return {
          x: gsap.quickTo(el, "x", { duration: 0.3, ease: "power3.out" }),
          y: gsap.quickTo(el, "y", { duration: 0.3, ease: "power3.out" }),
          z: gsap.quickTo(el, "z", { duration: 0.3, ease: "power3.out" }),
          rx: gsap.quickTo(el, "rotateX", { duration: 0.3, ease: "power3.out" }),
          rz: gsap.quickTo(el, "rotateZ", { duration: 0.3, ease: "power3.out" }),
        };
      }),
      exploding: false,
      engaged: false,
    };
    playGroups.push(group);
  }

  function restGroup(group) {
    if (group.exploding) return;
    group.tilts.forEach(function (el) {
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

  function applyGroup(group, px, py) {
    if (group.exploding || !isPlayable(group)) return false;
    var box = group.root.getBoundingClientRect();
    var pad = group.radius;
    if (px < box.left - pad || px > box.right + pad || py < box.top - pad || py > box.bottom + pad) {
      return false;
    }
    group.tilts.forEach(function (el, i) {
      var r = el.getBoundingClientRect();
      var off = repelOffset(
        px,
        py,
        r.left + r.width / 2,
        r.top + r.height / 2,
        group.rand[i].a,
        group.rand[i].s,
        group.radius
      );
      group.quick[i].x(off.x);
      group.quick[i].y(off.y);
      group.quick[i].z(off.z);
      group.quick[i].rx(off.rotateX);
      group.quick[i].rz(off.rotateZ);
    });
    return true;
  }

  function explodeGroup(group) {
    if (!group || group.exploding || reduce) return;
    group.exploding = true;
    var left = group.tilts.length;
    group.tilts.forEach(function (el) {
      var ang = Math.random() * Math.PI * 2;
      var mag = (group.radius < 100 ? 50 : 120) + Math.random() * (group.radius < 100 ? 70 : 160);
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
              if (left <= 0) group.exploding = false;
            },
          });
        },
      });
    });
  }

  function groupAt(px, py) {
    for (var i = 0; i < playGroups.length; i++) {
      var g = playGroups[i];
      if (!isPlayable(g)) continue;
      var box = g.root.getBoundingClientRect();
      var pad = g.radius;
      if (px >= box.left - pad && px <= box.right + pad && py >= box.top - pad && py <= box.bottom + pad) {
        return g;
      }
    }
    return null;
  }

  function onDocMove(e) {
    if (reduce) return;
    var px = e.clientX;
    var py = e.clientY;
    playGroups.forEach(function (g) {
      var hit = applyGroup(g, px, py);
      if (hit) g.engaged = true;
      else if (g.engaged) {
        g.engaged = false;
        restGroup(g);
      }
    });
  }

  var pointerDown = null;
  document.addEventListener("pointermove", onDocMove, { passive: true });
  document.addEventListener("pointerdown", function (e) {
    pointerDown = { x: e.clientX, y: e.clientY, group: groupAt(e.clientX, e.clientY) };
  }, { passive: true });
  document.addEventListener("pointerup", function (e) {
    if (!pointerDown) return;
    var moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
    var g = pointerDown.group;
    pointerDown = null;
    if (g && moved < 10 && !e.target.closest("[data-product], .unbox, a, button, input")) {
      explodeGroup(g);
    }
  });
  document.addEventListener("pointerleave", function () {
    playGroups.forEach(function (g) {
      if (g.engaged) {
        g.engaged = false;
        restGroup(g);
      }
    });
  });

  function enableAllLetterPlay() {
    document.querySelectorAll("[data-split]").forEach(registerPlay);
  }
  window.__tresoraPlayGroups = playGroups;
  window.__tresoraRegisterPlay = registerPlay;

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
        onComplete: function () {
          gsap.set(letters, { clearProps: "transform" });
        },
      }
    );
  }

  function restHeroGroups() {
    playGroups.forEach(function (g) {
      if (g.root.classList.contains("slide-title")) {
        g.engaged = false;
        restGroup(g);
      }
    });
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
    if (index !== prev || manual) {
      restHeroGroups();
      animateTitle(slides[index]);
      var title = slides[index].querySelector(".slide-title");
      if (title) registerPlay(title);
    }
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

  function pauseHero() {
    paused = true;
    if (hero) hero.classList.add("is-paused");
    if (pauseBtn) {
      pauseBtn.setAttribute("aria-pressed", "true");
      pauseBtn.setAttribute("aria-label", "Play slideshow");
    }
    if (timer) clearInterval(timer);
    timer = null;
  }

  function resumeHero() {
    paused = false;
    if (hero) hero.classList.remove("is-paused");
    if (pauseBtn) {
      pauseBtn.setAttribute("aria-pressed", "false");
      pauseBtn.setAttribute("aria-label", "Pause slideshow");
    }
    restartTimer();
  }

  window.__tresoraPauseHero = pauseHero;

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
        if (paused) resumeHero();
        else pauseHero();
      });
    }
    animateTitle(slides[0]);
    restartTimer();
  }

  if (!reduce && typeof gsap !== "undefined") enableAllLetterPlay();

  /* Section headings and word band — flip-in on .letter only (scatter uses .letter-tilt) */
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
          onLeave: function () {
            gsap.set(letters, { clearProps: "transform", opacity: 1 });
          },
          onEnterBack: function () {
            /* scrub resumes control of .letter only */
          },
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
          y: function (i) { return i % 2 === 0 ? -28 : 24; },
          rotateY: function (i) { return i % 2 === 0 ? 16 : -18; },
          rotateZ: function (i) { return i % 2 === 0 ? -6 : 8; },
          z: function (i) { return i % 2 === 0 ? 40 : -20; },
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
  ready.then(function () { requestAnimationFrame(startScrollAnim); }).catch(startScrollAnim);

  /* Gentle 3D tilt on product cards */
  var isCoarse = window.matchMedia("(hover: none), (pointer: coarse)").matches;
  if (!reduce && !isCoarse) {
    document.querySelectorAll(".card").forEach(function (card) {
      card.addEventListener("mousemove", function (e) {
        if (document.querySelector(".unbox.is-open")) return;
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

  /* ---- 3D unboxing product view ---- */
  var unbox = document.querySelector("[data-unbox]");
  var unboxTl = null;
  var lastHandle = null;

  function giftParts() {
    return {
      scene: unbox.querySelector(".gift-scene"),
      lid: unbox.querySelector(".gift-lid"),
      front: unbox.querySelector(".gift-wall--front"),
      back: unbox.querySelector(".gift-wall--back"),
      left: unbox.querySelector(".gift-wall--left"),
      right: unbox.querySelector(".gift-wall--right"),
      product: unbox.querySelector(".gift-item"),
      floor: unbox.querySelector(".gift-floor"),
      delivery: unbox.querySelector("[data-delivery]"),
      dog: unbox.querySelector("[data-dog]"),
      shadow: unbox.querySelector(".dog-shadow"),
      copy: unbox.querySelector(".unbox-copy"),
      world: unbox.querySelector(".unbox-world"),
    };
  }

  function closeBoxPose() {
    var p = giftParts();
    gsap.set(p.lid, { rotateX: 0 });
    gsap.set(p.front, { rotateX: 90 });
    gsap.set(p.back, { rotateX: -90 });
    gsap.set(p.left, { rotateY: -90 });
    gsap.set(p.right, { rotateY: 90 });
    gsap.set(p.product, { opacity: 0, scale: 0.7 });
    gsap.set(p.floor, { opacity: 0.55 });
  }

  function restoreBoxToMouth() {
    var p = giftParts();
    if (p.delivery && p.scene.parentNode !== p.delivery) {
      p.delivery.appendChild(p.scene);
    }
    gsap.set(p.scene, {
      position: "absolute",
      left: "90%",
      top: "40%",
      x: 0,
      y: 0,
      xPercent: 0,
      yPercent: 0,
      scale: 1,
      rotateX: 16,
      rotateY: -22,
      rotateZ: 4,
      opacity: 1,
    });
    closeBoxPose();
  }

  function releaseBoxToWorld() {
    var p = giftParts();
    if (!p.world || !p.scene || p.scene.parentNode === p.world) return;
    var r = p.scene.getBoundingClientRect();
    var wr = p.world.getBoundingClientRect();
    p.world.appendChild(p.scene);
    gsap.set(p.scene, {
      position: "absolute",
      left: r.left - wr.left,
      top: r.top - wr.top,
      x: 0,
      y: 0,
      xPercent: 0,
      yPercent: 0,
    });
  }

  function resetDelivery() {
    if (typeof gsap === "undefined") return;
    var p = giftParts();
    if (p.copy) {
      p.copy.classList.remove("is-on");
      gsap.set(p.copy, { opacity: 0, y: 16 });
    }
    if (p.dog) {
      gsap.set(p.dog, { x: 0, y: 0, rotate: 0, scale: 1, scaleX: 1, scaleY: 1, opacity: 1 });
    }
    if (p.shadow) gsap.set(p.shadow, { scaleX: 1, opacity: 0.45 });
    restoreBoxToMouth();
    if (p.delivery) {
      p.delivery.classList.remove("is-walking");
      var off = -Math.max(window.innerWidth, 900);
      gsap.set(p.delivery, { xPercent: -50, x: off, y: 0, rotate: 0, opacity: 1 });
    }
  }

  function placeOpenedBox() {
    var p = giftParts();
    if (p.world && p.scene.parentNode !== p.world) p.world.appendChild(p.scene);
    var wr = p.world ? p.world.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    var isNarrow = window.innerWidth < 801;
    gsap.set(p.scene, {
      position: "absolute",
      left: isNarrow ? wr.width * 0.5 : wr.width * 0.38,
      top: isNarrow ? wr.height * 0.28 : wr.height * 0.36,
      xPercent: -50,
      yPercent: -30,
      x: 0,
      y: 0,
      scale: isNarrow ? 1.35 : 1.7,
      rotateX: 62,
      rotateY: 0,
      rotateZ: -8,
      opacity: 1,
    });
  }

  function setGiftEndState() {
    if (typeof gsap === "undefined") return;
    var p = giftParts();
    if (p.delivery) {
      gsap.set(p.delivery, { xPercent: -50, x: 0, y: 0, opacity: 1 });
      p.delivery.classList.remove("is-walking");
    }
    if (p.dog) gsap.set(p.dog, { opacity: 0, x: 0, y: 0, rotate: 0, scale: 1 });
    if (p.shadow) gsap.set(p.shadow, { opacity: 0 });
    placeOpenedBox();
    gsap.set(p.lid, { rotateX: -140 });
    gsap.set([p.front, p.back, p.left, p.right], { rotateX: 0, rotateY: 0 });
    gsap.set(p.product, { opacity: 1, scale: 1 });
    gsap.set(p.floor, { opacity: 1 });
    if (p.copy) {
      gsap.set(p.copy, { opacity: 1, y: 0 });
      p.copy.classList.add("is-on");
    }
  }

  function buildUnboxTimeline() {
    if (typeof gsap === "undefined") return null;
    var p = giftParts();
    var tl = gsap.timeline({ defaults: { ease: "power2.out" } });
    resetDelivery();

    tl.add(function () {
      if (p.delivery) p.delivery.classList.add("is-walking");
    });
    tl.to(p.delivery, { x: 0, duration: 2, ease: "power2.inOut" }, 0);
    tl.to(p.dog, { y: -16, rotate: 3.2, duration: 0.25, ease: "sine.inOut", yoyo: true, repeat: 7 }, 0);
    tl.to(p.scene, { y: -16, duration: 0.25, ease: "sine.inOut", yoyo: true, repeat: 7 }, 0);
    if (p.shadow) {
      tl.to(p.shadow, { scaleX: 0.72, opacity: 0.22, duration: 0.25, ease: "sine.inOut", yoyo: true, repeat: 7 }, 0);
    }

    tl.add(function () {
      if (p.delivery) p.delivery.classList.remove("is-walking");
    });
    tl.to(p.dog, { y: 0, rotate: 0, duration: 0.16, ease: "power2.out" });
    tl.to(p.scene, { y: 0, duration: 0.16, ease: "power2.out" }, "<");
    if (p.shadow) tl.to(p.shadow, { scaleX: 1, opacity: 0.45, duration: 0.16 }, "<");

    tl.add(function () {
      releaseBoxToWorld();
    });
    tl.to(p.scene, { y: -26, duration: 0.16, ease: "power2.out" });
    tl.to(p.scene, {
      left: function () {
        var wr = p.world.getBoundingClientRect();
        var isNarrow = window.innerWidth < 801;
        return (isNarrow ? wr.width * 0.5 : wr.width * 0.42) - p.scene.offsetWidth * 0.5;
      },
      top: function () {
        var wr = p.world.getBoundingClientRect();
        return window.innerWidth < 801 ? wr.height * 0.26 : wr.height * 0.34;
      },
      y: 0,
      scale: window.innerWidth < 801 ? 1.25 : 1.45,
      rotateX: 26,
      rotateY: -12,
      rotateZ: 0,
      duration: 0.42,
      ease: "back.out(1.7)",
    });

    tl.to(p.dog, { scaleY: 0.86, scaleX: 1.08, duration: 0.12, ease: "power2.out" }, "-=0.42");
    tl.to(p.dog, { scaleY: 1.08, scaleX: 0.95, rotate: 10, duration: 0.14, ease: "power2.inOut" });
    tl.to(p.dog, { scaleY: 1, scaleX: 1, rotate: 0, duration: 0.2, ease: "back.out(2.2)" });

    tl.to(p.dog, { x: function () { return window.innerWidth * 0.8; }, duration: 0.9, ease: "power1.in" });
    tl.to(p.dog, { y: -10, rotate: 4, duration: 0.18, ease: "sine.inOut", yoyo: true, repeat: 4 }, "<");
    tl.to(p.dog, { opacity: 0, duration: 0.28 }, "-=0.32");
    if (p.shadow) tl.to(p.shadow, { opacity: 0, duration: 0.25 }, "<");

    tl.to(p.scene, {
      rotateX: 62,
      rotateY: 0,
      rotateZ: -8,
      scale: window.innerWidth < 801 ? 1.35 : 1.7,
      duration: 0.55,
      ease: "power2.inOut",
    });

    tl.to(p.lid, { rotateX: -140, duration: 0.75, ease: "power2.out" }, "+=0.08");
    tl.to(p.front, { rotateX: 0, duration: 0.7, ease: "back.out(1.35)" }, "-=0.15");
    tl.to(p.left, { rotateY: 0, duration: 0.7, ease: "back.out(1.35)" }, "-=0.55");
    tl.to(p.right, { rotateY: 0, duration: 0.7, ease: "back.out(1.35)" }, "-=0.55");
    tl.to(p.back, { rotateX: 0, duration: 0.7, ease: "back.out(1.35)" }, "-=0.55");
    tl.to(p.floor, { opacity: 1, duration: 0.4 }, "-=0.6");
    tl.to(p.product, { opacity: 1, scale: 1, duration: 0.55, ease: "power2.out" }, "-=0.35");
    if (p.copy) {
      tl.to(p.copy, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", onStart: function () { p.copy.classList.add("is-on"); } }, "-=0.3");
    }
    return tl;
  }

  function fillUnbox(handle) {
    var catalog = window.TRESORA_PRODUCTS || {};
    var data = catalog[handle];
    if (!data) return false;
    lastHandle = handle;
    unbox.querySelector("[data-unbox-img]").src = data.image;
    unbox.querySelector("[data-unbox-img]").alt = data.title;
    unbox.querySelector("[data-unbox-title]").textContent = data.title;
    unbox.querySelector("[data-unbox-price]").textContent = data.price;
    unbox.querySelector("[data-unbox-desc]").textContent = data.description;
    var link = unbox.querySelector("[data-unbox-link]");
    link.href = data.url;
    var sold = unbox.querySelector("[data-unbox-sold]");
    if (sold) sold.hidden = !!data.available;
    return true;
  }

  function openUnbox(handle) {
    if (!unbox) return;
    if (!fillUnbox(handle)) return;
    unbox.classList.add("is-open");
    unbox.removeAttribute("hidden");
    unbox.setAttribute("aria-hidden", "false");
    document.body.classList.add("unbox-lock");
    pauseHero();
    var closeBtn = unbox.querySelector("[data-unbox-close]");
    if (closeBtn) closeBtn.focus();
    if (unboxTl) unboxTl.kill();
    if (reduce) {
      unbox.classList.add("is-static");
      setGiftEndState();
      unboxTl = null;
      return;
    }
    unbox.classList.remove("is-static");
    unboxTl = buildUnboxTimeline();
  }

  function closeUnbox() {
    if (!unbox || !unbox.classList.contains("is-open")) return;
    function hide() {
      unbox.classList.remove("is-open", "is-static");
      unbox.setAttribute("hidden", "");
      unbox.setAttribute("aria-hidden", "true");
      document.body.classList.remove("unbox-lock");
      if (unboxTl) {
        unboxTl.kill();
        unboxTl = null;
      }
      resumeHero();
    }
    if (reduce || typeof gsap === "undefined") {
      hide();
      return;
    }
    var p = giftParts();
    var close = gsap.timeline({ onComplete: hide });
    if (p.copy) close.to(p.copy, { opacity: 0, duration: 0.15, ease: "power2.in" }, 0);
    close.to(p.product, { opacity: 0, scale: 0.85, duration: 0.16, ease: "power2.in" }, 0);
    close.to([p.front, p.back, p.left, p.right, p.lid], {
      rotateX: function (i, el) {
        if (el.classList.contains("gift-wall--front")) return 90;
        if (el.classList.contains("gift-wall--back")) return -90;
        if (el.classList.contains("gift-lid")) return 0;
        return 0;
      },
      rotateY: function (i, el) {
        if (el.classList.contains("gift-wall--left")) return -90;
        if (el.classList.contains("gift-wall--right")) return 90;
        return 0;
      },
      duration: 0.26,
      ease: "power2.in",
    }, 0);
    close.to(p.scene, { scale: 0.5, opacity: 0, duration: 0.26, ease: "power2.in" }, 0.06);
    if (p.dog) close.to(p.dog, { opacity: 0, duration: 0.16, ease: "power2.in" }, 0);
    unboxTl = null;
  }

  function replayUnbox() {
    if (!unbox || !unbox.classList.contains("is-open")) return;
    if (reduce) {
      unbox.classList.add("is-static");
      setGiftEndState();
      return;
    }
    if (unboxTl) unboxTl.kill();
    unbox.classList.remove("is-static");
    unboxTl = buildUnboxTimeline();
  }

  window.__tresoraOpenUnbox = openUnbox;
  window.__tresoraCloseUnbox = closeUnbox;
  window.__tresoraUnboxTimeline = function () { return unboxTl; };

  document.addEventListener("click", function (e) {
    var trigger = e.target.closest("[data-product]");
    if (trigger) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
      var handle = trigger.getAttribute("data-product");
      if (handle && window.TRESORA_PRODUCTS && window.TRESORA_PRODUCTS[handle]) {
        e.preventDefault();
        openUnbox(handle);
      }
    }
  });

  if (unbox) {
    var closeBtn = unbox.querySelector("[data-unbox-close]");
    var replayBtn = unbox.querySelector("[data-unbox-replay]");
    var backdrop = unbox.querySelector("[data-unbox-backdrop]");
    if (closeBtn) closeBtn.addEventListener("click", closeUnbox);
    if (replayBtn) replayBtn.addEventListener("click", replayUnbox);
    if (backdrop) backdrop.addEventListener("click", closeUnbox);
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeUnbox();
  });
})();
