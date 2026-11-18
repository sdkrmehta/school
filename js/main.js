/* ============================================================
   S.B. PUBLIC SCHOOL — Main JavaScript
   ============================================================ */

document.addEventListener('DOMContentLoaded', function () {

  // ── 1. Hamburger Menu ──────────────────────────────────────
  const hamburger = document.querySelector('.hamburger');
  const navMenu = document.querySelector('.nav-menu');
  if (hamburger && navMenu) {
    hamburger.addEventListener('click', () => {
      hamburger.classList.toggle('open');
      navMenu.classList.toggle('open');
    });
    // Close menu on link click
    navMenu.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        hamburger.classList.remove('open');
        navMenu.classList.remove('open');
      });
    });
  }

  // ── 2. Sticky Navbar on Scroll ─────────────────────────────
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    window.addEventListener('scroll', () => {
      navbar.classList.toggle('scrolled', window.scrollY > 80);
    });
  }

  // ── 3. Active Nav Link Highlight ───────────────────────────
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-menu a').forEach(link => {
    const href = link.getAttribute('href');
    if (href === currentPage || (currentPage === '' && href === 'index.html')) {
      link.classList.add('active');
    }
  });

  // ── 4. Scroll-to-Top Button ────────────────────────────────
  const scrollTopBtn = document.querySelector('.scroll-top');
  if (scrollTopBtn) {
    window.addEventListener('scroll', () => {
      scrollTopBtn.classList.toggle('show', window.scrollY > 400);
    });
    scrollTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // ── 5. Stats Counter Animation ─────────────────────────────
  const counters = document.querySelectorAll('[data-count]');
  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !entry.target.dataset.counted) {
        entry.target.dataset.counted = true;
        const target = parseInt(entry.target.dataset.count);
        const duration = 2000;
        const step = target / (duration / 16);
        let current = 0;
        const timer = setInterval(() => {
          current += step;
          if (current >= target) {
            current = target;
            clearInterval(timer);
          }
          entry.target.textContent = Math.floor(current);
        }, 16);
      }
    });
  }, { threshold: 0.5 });
  counters.forEach(c => counterObserver.observe(c));

  // ── 6. Fade-In Scroll Animation ────────────────────────────
  const fadeEls = document.querySelectorAll('.fade-in');
  if (fadeEls.length) {
    const fadeObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          fadeObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    fadeEls.forEach(el => fadeObserver.observe(el));
  }

  // ── 7. Gallery Lightbox ────────────────────────────────────
  const lightbox = document.querySelector('.lightbox');
  const lightboxClose = document.querySelector('.lightbox-close');
  const galleryThumbs = document.querySelectorAll('.gallery-thumb[data-title]');

  if (lightbox) {
    galleryThumbs.forEach((thumb, index) => {
      thumb.addEventListener('click', () => {
        const title = thumb.dataset.title || 'School Photo';
        const color1 = thumb.dataset.color1 || '#1A3A6B';
        const color2 = thumb.dataset.color2 || '#2a5298';
        const imgWrap = lightbox.querySelector('.lightbox-img-wrap');
        if (imgWrap) {
          imgWrap.style.background = `linear-gradient(135deg, ${color1}, ${color2})`;
          imgWrap.innerHTML = `<div style="text-align:center;color:white;padding:40px">
            <i class="fas fa-image" style="font-size:5rem;opacity:0.4;display:block;margin-bottom:20px"></i>
            <h3 style="font-size:1.4rem;font-family:'Poppins',sans-serif">${title}</h3>
          </div>`;
        }
        lightbox.classList.add('active');
        document.body.style.overflow = 'hidden';
      });
    });

    if (lightboxClose) {
      lightboxClose.addEventListener('click', closeLightbox);
    }
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeLightbox();
    });
  }

  function closeLightbox() {
    if (lightbox) {
      lightbox.classList.remove('active');
      document.body.style.overflow = '';
    }
  }

  // ── 8. Gallery Filter Buttons ──────────────────────────────
  const filterBtns = document.querySelectorAll('.gallery-filter-btn');
  const galleryItems = document.querySelectorAll('.gallery-item[data-category]');

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;
      galleryItems.forEach(item => {
        const show = filter === 'all' || item.dataset.category === filter;
        item.style.display = show ? 'block' : 'none';
      });
    });
  });

  // ── 9. Smooth Scroll for Anchor Links ─────────────────────
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
      const target = document.querySelector(this.getAttribute('href'));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  // ── 10. Contact Form Validation ────────────────────────────
  const contactForm = document.querySelector('#contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const name = contactForm.querySelector('[name="name"]');
      const phone = contactForm.querySelector('[name="phone"]');
      const message = contactForm.querySelector('[name="message"]');
      let valid = true;

      [name, phone, message].forEach(field => {
        if (field && !field.value.trim()) {
          field.style.borderColor = '#ef4444';
          valid = false;
        } else if (field) {
          field.style.borderColor = '#16A34A';
        }
      });

      if (phone && phone.value && !/^\d{10}$/.test(phone.value.replace(/\s/g, ''))) {
        phone.style.borderColor = '#ef4444';
        valid = false;
      }

      if (valid) {
        const submitBtn = contactForm.querySelector('[type="submit"]');
        if (submitBtn) {
          submitBtn.textContent = '✓ Message Sent! We will contact you soon.';
          submitBtn.style.background = '#16A34A';
          submitBtn.disabled = true;
        }
        contactForm.reset();
      }
    });
  }

  // ── 11. Accordion FAQ ──────────────────────────────────────
  document.querySelectorAll('.accordion-header').forEach(header => {
    header.addEventListener('click', () => {
      const body = header.nextElementSibling;
      const isOpen = header.classList.contains('open');
      // Close all
      document.querySelectorAll('.accordion-header').forEach(h => {
        h.classList.remove('open');
        if (h.nextElementSibling) h.nextElementSibling.classList.remove('open');
      });
      // Open clicked if was closed
      if (!isOpen) {
        header.classList.add('open');
        if (body) body.classList.add('open');
      }
    });
  });

  // ── 12. Set Current Year in Footer ────────────────────────
  const yearEl = document.querySelector('.current-year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // ── 14. Admission Form Validation ─────────────────────────
  const admissionForm = document.querySelector('#admission-form');
  if (admissionForm) {
    admissionForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const submitBtn = admissionForm.querySelector('[type="submit"]');
      if (submitBtn) {
        submitBtn.textContent = '✓ Enquiry Submitted! Our team will call you within 24 hours.';
        submitBtn.style.background = '#16A34A';
        submitBtn.disabled = true;
        admissionForm.reset();
      }
    });
  }

  // ── 15. Lazy Image Loading ─────────────────────────────────
  const lazyImages = document.querySelectorAll('img[data-src]');
  if (lazyImages.length) {
    const imgObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          img.src = img.dataset.src;
          img.removeAttribute('data-src');
          imgObserver.unobserve(img);
        }
      });
    });
    lazyImages.forEach(img => imgObserver.observe(img));
  }

});
