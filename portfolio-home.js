const runway = document.querySelector('.showreel-runway');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const background = runway.querySelector('video');
const sound = runway.querySelector('.showreel-sound');
const soundIcon = sound.querySelector('span');
let soundChanged = false;
let waitingForAudioPermission = false;
let showreelVisible = isShowreelVisible();
let frame;

function isShowreelVisible() {
  const bounds = background.getBoundingClientRect();
  return bounds.bottom > 0 && bounds.top < innerHeight;
}

function updateShowreel() {
  frame = undefined;
  const distance = Math.max(1, runway.offsetHeight - runway.firstElementChild.offsetHeight);
  const progress = motion.matches ? 0 : Math.max(0, Math.min(1, -runway.getBoundingClientRect().top / distance));
  runway.style.setProperty('--showreel-progress', progress);
}

function followScroll() {
  if (frame === undefined) frame = requestAnimationFrame(updateShowreel);
}

function updateSoundLabel() {
  const audible = !background.muted && !background.paused;
  soundIcon.textContent = audible ? '🔊' : '🔇';
  sound.setAttribute('aria-label', audible ? 'Mute showreel' : 'Unmute showreel');
}

async function applyMotion() {
  followScroll();
  if (motion.matches || !showreelVisible) {
    background.pause();
    updateSoundLabel();
    return;
  }

  try {
    await background.play();
  } catch (error) {
    if (error.name !== 'NotAllowedError' || soundChanged || motion.matches || !showreelVisible) return;
    waitingForAudioPermission = true;
    background.muted = true;
    await background.play().catch(() => {});
  } finally {
    updateSoundLabel();
  }
}

addEventListener('scroll', followScroll, { passive: true });
addEventListener('resize', followScroll, { passive: true });
motion.addEventListener('change', applyMotion);
['play', 'pause', 'volumechange'].forEach(event => background.addEventListener(event, updateSoundLabel));

sound.addEventListener('click', () => {
  if (!showreelVisible) return;
  soundChanged = true;
  waitingForAudioPermission = false;
  background.muted = !(background.paused || background.muted);
  if (!background.muted) background.play().catch(updateSoundLabel);
  updateSoundLabel();
});

function retryAudiblePlayback(event) {
  if (!waitingForAudioPermission || soundChanged || motion.matches ||
      !showreelVisible || sound.contains(event.target)) return;
  if (event.type === 'keydown' && (event.key === 'Escape' || event.repeat)) return;
  waitingForAudioPermission = false;
  background.muted = false;
  background.play().catch(() => {
    if (soundChanged) return;
    background.muted = true;
    if (showreelVisible && !motion.matches) background.play().catch(() => {});
    waitingForAudioPermission = true;
  });
}

document.addEventListener('click', retryAudiblePlayback);
document.addEventListener('keydown', retryAudiblePlayback);
const visibilityObserver = new IntersectionObserver(([entry]) => {
  const visible = entry.isIntersecting && entry.intersectionRatio > 0;
  if (visible === showreelVisible) return;
  showreelVisible = visible;
  applyMotion();
});
visibilityObserver.observe(background);
applyMotion();

/* Original 3D carousel with the Home work catalogue. */
(function () {
  const CARDS = [
    {"name": "Films", "tag": "Film &amp; documentary", "loc": "Selected films", "src": "assets/film/thumbs/film-01.jpg", "href": "films.html"},
    {"name": "Images", "tag": "Photography", "loc": "The photo archive", "src": "assets/web/Index/DSC04355.JPG", "href": "festivals.html"},
    {"name": "Journey", "tag": "Creative direction", "loc": "Brand and marketing work", "src": "assets/scapia-leapyear.jpg", "href": "journey.html"},
    {"name": "Dance of God", "tag": "Documentary", "loc": "Theyyam", "src": "assets/film/thumbs/film-02.jpg", "href": "films.html#dance-of-god"},
    {"name": "Wari Festival", "tag": "Photography", "loc": "Pandharpur, Maharashtra", "src": "assets/web/Festival photos/wari festival/DSC04355.JPG", "href": "festivals.html#story-wari"},
    {"name": "Underwater Life", "tag": "Short film", "loc": "Documentary &amp; travel", "src": "assets/film/thumbs/film-03.jpg", "href": "films.html#underwater-life"},
    {"name": "Dahi Handi", "tag": "Photography", "loc": "Mumbai, Maharashtra", "src": "assets/web/Index/DSC01223.JPG", "href": "festivals.html#story-dahi_handi"},
    {"name": "An Aesthetic Film", "tag": "Campaign film", "loc": "Commercial", "src": "assets/film/thumbs/film-04.jpg", "href": "films.html#aesthetic-film"},
    {"name": "Theyyam", "tag": "Photography", "loc": "Kannur, Kerala", "src": "assets/web/Festival photos/Theyyam/DSC08815.JPG", "href": "festivals.html#theyyam"},
    {"name": "Kalaripayattu", "tag": "Documentary", "loc": "Documentary &amp; travel", "src": "assets/film/thumbs/film-11.jpg", "href": "films.html#kalaripayattu"},
    {"name": "Portraits", "tag": "Photography", "loc": "Faces from the field", "src": "assets/web/Index/DSC_3178.JPG", "href": "festivals.html#story-portrait_collection"},
    {"name": "Altius Hospital", "tag": "Brand film", "loc": "Corporate", "src": "assets/film/thumbs/film-12.jpg", "href": "films.html#corporate"},
    {"name": "Weddings", "tag": "Photography", "loc": "Wedding series", "src": "assets/web/Index/DSC02271.JPG", "href": "festivals.html#story-wedding_collection"},
    {"name": "Indian Ocean", "tag": "Concert film", "loc": "Live performances", "src": "assets/film/thumbs/film-07.jpg", "href": "films.html#indian-ocean"},
    {"name": "Ganesh Festival", "tag": "Photography", "loc": "Mumbai, Maharashtra", "src": "assets/web/Index/DSC_2598.JPG", "href": "festivals.html#story-ganesh"},
  ];

  const scene = document.getElementById('carouselScene');
  const wrap  = document.getElementById('carouselWrap');
  if (!scene || !wrap) return;

  const N      = CARDS.length;
  const SLOT   = 220;
  const RADIUS = Math.round(SLOT * N / (2 * Math.PI));
  const ANGLE  = 360 / N;

  /* Rotation state — declared before card build so handlers can close over it */
  let rot      = 0;
  let target   = 0;
  let dragging = false;
  let dragX    = 0;
  let dragged  = false;
  let hovered  = false;   /* long-hover pause flag */
  const AUTO   = 0.1;

  /* Build cards */
  CARDS.forEach(function (d, i) {
    const ang  = ANGLE * i;
    const card = document.createElement('a');
    card.href = d.href;
    card.className = 'carousel-card';
    card.style.transform = `rotateY(${ang}deg) translateZ(${RADIUS}px)`;
    card.innerHTML =
      `<img src="${d.src}" alt="" loading="lazy">` +
      `<span class="carousel-card-overlay">` +
        `<span class="carousel-card-tag">${d.tag}</span>` +
        `<span class="carousel-card-name">${d.name}</span>` +
        `<span class="carousel-card-loc">${d.loc}</span>` +
      `</span>`;
    /* Hover: push card forward in 3D + pause spin after 700ms */
    const baseTransform  = `rotateY(${ang}deg) translateZ(${RADIUS}px)`;
    const frontTransform = `rotateY(${ang}deg) translateZ(${RADIUS + 50}px)`;
    let hoverTimer;
    card.addEventListener('mouseenter', function () {
      card.style.transform = frontTransform;
      hoverTimer = setTimeout(function () { hovered = true; }, 700);
    });
    card.addEventListener('mouseleave', function () {
      card.style.transform = baseTransform;
      clearTimeout(hoverTimer);
      hovered = false;
    });
    scene.appendChild(card);
  });

  function applyRot(r) {
    scene.style.transform = `rotateY(${r}deg)`;
  }
  applyRot(0);

  (function rafLoop() {
    if (!dragging && !hovered && !motion.matches && !wrap.contains(document.activeElement)) target += AUTO;
    rot += (target - rot) * 0.055;
    applyRot(rot);
    requestAnimationFrame(rafLoop);
  })();

  /* Pointer drag — use window listeners so no capture needed */
  wrap.addEventListener('pointerdown', function (e) {
    dragging = true;
    dragged  = false;
    dragX    = e.clientX;
  });

  window.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    const dx = e.clientX - dragX;
    if (Math.abs(dx) > 4) dragged = true;
    target -= dx * 0.3;
    dragX = e.clientX;
  });

  wrap.addEventListener('pointercancel', function () { dragging = false; });
  wrap.addEventListener('dragstart', function (e) { e.preventDefault(); });

  window.addEventListener('pointerup', function () {
    if (!dragging) return;
    dragging = false;
    setTimeout(function () { dragged = false; }, 80);
  });

  /* Click delegation on wrap (covers touch / pointer-click) */
  wrap.addEventListener('click', function (e) {
    if (dragged && e.detail) e.preventDefault();
  });

  /* Prev / Next buttons */
  const prevBtn = document.getElementById('carouselPrev');
  const nextBtn = document.getElementById('carouselNext');
  if (prevBtn) prevBtn.addEventListener('click', () => { target -= ANGLE; });
  if (nextBtn) nextBtn.addEventListener('click', () => { target += ANGLE; });
})();
