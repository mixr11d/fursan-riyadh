(function () {
  'use strict';

  var trackingConfig = window.__TRACKING_CONFIG__ || {};
  var clientWhatsappNumber =
    typeof trackingConfig.whatsappNumber === 'string'
      ? trackingConfig.whatsappNumber.replace(/\D/g, '')
      : '';
  var defaultWhatsappPrefix =
    typeof trackingConfig.whatsappDefaultMessage === 'string'
      ? trackingConfig.whatsappDefaultMessage
      : '';

  // تحديث السنة الحالية في الفوتر
  var yearEl = document.getElementById('currentYear');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // قائمة الجوال والقائمة المنسدلة للخدمات
  var menuToggle = document.getElementById('menuToggle');
  var mainNav = document.getElementById('mainNav');
  var dropdownToggles = document.querySelectorAll('.nav-dropdown-toggle');

  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', function () {
      var isOpen = mainNav.classList.toggle('is-open');
      menuToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  }

  dropdownToggles.forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var targetId = btn.getAttribute('aria-controls');
      var dropdown = targetId ? document.getElementById(targetId) : btn.nextElementSibling;
      if (!dropdown) return;
      var isOpen = dropdown.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  });

  document.addEventListener('click', function (event) {
    if (mainNav && mainNav.classList.contains('is-open')) {
      if (!mainNav.contains(event.target) && menuToggle && !menuToggle.contains(event.target)) {
        mainNav.classList.remove('is-open');
        menuToggle.setAttribute('aria-expanded', 'false');
      }
    }
    dropdownToggles.forEach(function (btn) {
      var targetId = btn.getAttribute('aria-controls');
      var dropdown = targetId ? document.getElementById(targetId) : btn.nextElementSibling;
      if (dropdown && dropdown.classList.contains('is-open')) {
        if (!dropdown.contains(event.target) && !btn.contains(event.target)) {
          dropdown.classList.remove('is-open');
          btn.setAttribute('aria-expanded', 'false');
        }
      }
    });
  });

  // زر الصعود للأعلى بعد 350px
  var scrollTopBtn = document.getElementById('scrollTopBtn');
  if (scrollTopBtn) {
    var toggleScrollBtn = function () {
      if (window.scrollY > 350) {
        scrollTopBtn.classList.add('is-visible');
      } else {
        scrollTopBtn.classList.remove('is-visible');
      }
    };
    window.addEventListener('scroll', toggleScrollBtn, { passive: true });
    toggleScrollBtn();

    scrollTopBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // الأسئلة الشائعة (Accordion)
  var faqQuestions = document.querySelectorAll('.faq-question');
  faqQuestions.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var expanded = btn.getAttribute('aria-expanded') === 'true';
      var answer = btn.nextElementSibling;
      btn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
      if (answer) {
        answer.classList.toggle('is-open', !expanded);
      }
    });
  });

  // تكبير صور المعارض عند النقر
  var galleryImages = document.querySelectorAll('.gallery-item img');
  if (galleryImages.length > 0) {
    var modal = document.createElement('div');
    modal.className = 'lightbox-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'معاينة الصورة');
    modal.innerHTML =
      '<div class="lightbox-modal__content">' +
      '<button type="button" class="lightbox-modal__close" aria-label="إغلاق المعاينة">&times;</button>' +
      '<img src="" alt="" class="lightbox-modal__img">' +
      '<p class="lightbox-modal__caption"></p>' +
      '</div>';
    document.body.appendChild(modal);

    var modalImg = modal.querySelector('.lightbox-modal__img');
    var modalCaption = modal.querySelector('.lightbox-modal__caption');
    var modalClose = modal.querySelector('.lightbox-modal__close');

    var closeLightbox = function () {
      modal.classList.remove('is-open');
      modalImg.src = '';
    };

    galleryImages.forEach(function (img) {
      img.addEventListener('click', function () {
        modalImg.src = img.currentSrc || img.src;
        modalImg.alt = img.alt || '';
        modalCaption.textContent = img.alt || '';
        modal.classList.add('is-open');
      });
    });

    modalClose.addEventListener('click', closeLightbox);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeLightbox();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        closeLightbox();
      }
    });
  }

  // نموذج طلب الخدمة السريع عبر الواتساب
  function setFieldError(field, message) {
    if (!field) return;
    var group = field.closest('.form-group');
    var errorEl = group ? group.querySelector('.form-error') : null;
    if (message) {
      field.classList.add('is-invalid');
      if (errorEl) errorEl.textContent = message;
    } else {
      field.classList.remove('is-invalid');
      if (errorEl) errorEl.textContent = '';
    }
  }

  var whatsappForms = document.querySelectorAll('form[data-whatsapp-form="true"]');
  whatsappForms.forEach(function (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var nameField = form.querySelector('[name="name"]');
      var phoneField = form.querySelector('[name="phone"]');
      var serviceField = form.querySelector('[name="service"]');
      var neighborhoodField = form.querySelector('[name="neighborhood"]');
      var notesField = form.querySelector('[name="notes"]');
      var statusEl = form.querySelector('.form-status');

      var nameVal = nameField ? nameField.value.trim() : '';
      var phoneVal = phoneField ? phoneField.value.trim() : '';
      var serviceVal = serviceField ? serviceField.value.trim() : '';
      var neighborhoodVal = neighborhoodField ? neighborhoodField.value.trim() : '';
      var notesVal = notesField ? notesField.value.trim() : '';

      var isValid = true;
      var firstInvalid = null;

      if (!nameVal || nameVal.length < 2) {
        setFieldError(nameField, 'الرجاء إدخال الاسم');
        isValid = false;
        firstInvalid = firstInvalid || nameField;
      } else {
        setFieldError(nameField, '');
      }

      var cleanPhone = phoneVal.replace(/\D/g, '');
      if (!cleanPhone || cleanPhone.length < 9 || cleanPhone.length > 15) {
        setFieldError(phoneField, 'الرجاء إدخال رقم جوال صحيح');
        isValid = false;
        firstInvalid = firstInvalid || phoneField;
      } else {
        setFieldError(phoneField, '');
      }

      if (serviceField && !serviceVal) {
        setFieldError(serviceField, 'الرجاء اختيار الخدمة المطلوبة');
        isValid = false;
        firstInvalid = firstInvalid || serviceField;
      } else if (serviceField) {
        setFieldError(serviceField, '');
      }

      if (!isValid) {
        if (statusEl) {
          statusEl.textContent = 'يرجى التأكد من الحقول المطلوبة أعلاه.';
          statusEl.className = 'form-status form-status--error';
        }
        if (firstInvalid && typeof firstInvalid.focus === 'function') {
          firstInvalid.focus();
        }
        return;
      }

      if (!clientWhatsappNumber) {
        if (statusEl) {
          statusEl.textContent = 'رقم الواتساب غير متاح حالياً، يرجى المحاولة لاحقاً.';
          statusEl.className = 'form-status form-status--error';
        }
        return;
      }

      // إطلاق تحويل نموذج الواتساب أولاً بعد نجاح التحقق
      if (typeof window.trackGoogleConversion === 'function') {
        window.trackGoogleConversion('form_whatsapp');
      }

      var messageLines = [
        defaultWhatsappPrefix + (serviceVal ? serviceVal : ''),
        'الاسم: ' + nameVal,
        'رقم الجوال: ' + phoneVal
      ];
      if (neighborhoodVal) {
        messageLines.push('الموقع / الحي: ' + neighborhoodVal);
      }
      if (notesVal) {
        messageLines.push('التفاصيل: ' + notesVal);
      }

      var finalMessage = messageLines.join('\n');
      var whatsappUrl =
        'https://wa.me/' + clientWhatsappNumber + '?text=' + encodeURIComponent(finalMessage);

      if (statusEl) {
        statusEl.textContent = 'جاري تحويلك إلى واتساب لإرسال الطلب...';
        statusEl.className = 'form-status form-status--success';
      }

      var win = window.open(whatsappUrl, '_blank');
      if (win) {
        try {
          win.opener = null;
        } catch (e) {}
      } else {
        setTimeout(function () {
          window.location.href = whatsappUrl;
        }, 250);
      }
    });
  });
})();
