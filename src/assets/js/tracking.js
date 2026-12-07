(function () {
  'use strict';

  var config = window.__TRACKING_CONFIG__ || {};
  var conversionId = typeof config.conversionId === 'string' ? config.conversionId.trim() : '';
  var labels = config.labels && typeof config.labels === 'object' ? config.labels : {};
  var lastTrackedMap = {};
  var DEBOUNCE_MS = 2000;

  function hasValidConversionId() {
    return Boolean(conversionId && conversionId.indexOf('AW-') === 0);
  }

  function ensureGtagSetup() {
    if (!hasValidConversionId()) return false;

    if (!window.dataLayer) {
      window.dataLayer = [];
    }

    if (typeof window.gtag !== 'function') {
      window.gtag = function () {
        window.dataLayer.push(arguments);
      };
    }

    var existingScript = document.querySelector('script[src*="googletagmanager.com/gtag/js"]');
    if (!existingScript) {
      var script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(conversionId);
      document.head.appendChild(script);
      window.gtag('js', new Date());
      window.gtag('config', conversionId);
    }

    return true;
  }

  function resolveLabel(type) {
    if (type === 'call') {
      return typeof labels.call === 'string' ? labels.call.trim() : '';
    }
    if (type === 'whatsapp') {
      return typeof labels.whatsapp === 'string' ? labels.whatsapp.trim() : '';
    }
    if (type === 'form_whatsapp') {
      var formLabel = typeof labels.form_whatsapp === 'string' ? labels.form_whatsapp.trim() : '';
      if (formLabel) return formLabel;
      return typeof labels.whatsapp === 'string' ? labels.whatsapp.trim() : '';
    }
    return '';
  }

  window.trackGoogleConversion = function (type) {
    if (!hasValidConversionId()) return false;
    if (type !== 'call' && type !== 'whatsapp' && type !== 'form_whatsapp') return false;

    var label = resolveLabel(type);
    if (!label) return false;

    var now = Date.now();
    if (lastTrackedMap[type] && now - lastTrackedMap[type] < DEBOUNCE_MS) {
      return false;
    }
    lastTrackedMap[type] = now;

    if (!ensureGtagSetup()) return false;

    try {
      window.gtag('event', 'conversion', {
        send_to: conversionId + '/' + label,
        transport_type: 'beacon'
      });
      return true;
    } catch (err) {
      return false;
    }
  };

  if (hasValidConversionId()) {
    ensureGtagSetup();
  }

  document.addEventListener(
    'click',
    function (event) {
      if (!event.target || typeof event.target.closest !== 'function') return;
      var link = event.target.closest('a');
      if (!link) return;

      // استثناء المطور الصارم قبل أي فحص آخر
      if (
        link.getAttribute('data-no-track') === 'true' ||
        link.hasAttribute('data-no-track') ||
        link.closest('[data-no-track="true"]')
      ) {
        return;
      }

      // استثناء الأرقام المحظورة ديناميكياً من الإعدادات المركزية
      var rawHref = (link.getAttribute('href') || link.href || '').trim();
      if (!rawHref) return;
      var lowerHref = rawHref.toLowerCase();
      var cleanNumbers = rawHref.replace(/\D/g, '');
      var excluded =
        window.__TRACKING_CONFIG__ && Array.isArray(window.__TRACKING_CONFIG__.excludedPhones)
          ? window.__TRACKING_CONFIG__.excludedPhones
          : [];

      if (
        excluded.some(function (num) {
          var cleanExcluded = String(num || '').replace(/\D/g, '');
          return cleanExcluded && cleanNumbers.indexOf(cleanExcluded) !== -1;
        })
      ) {
        return;
      }

      // معالجة تحويلات اتصال العميل
      if (lowerHref.indexOf('tel:') === 0) {
        window.trackGoogleConversion('call');
        return;
      }

      // معالجة تحويلات واتساب العميل
      if (
        lowerHref.indexOf('wa.me') !== -1 ||
        lowerHref.indexOf('api.whatsapp.com') !== -1 ||
        lowerHref.indexOf('whatsapp.com/send') !== -1 ||
        lowerHref.indexOf('whatsapp://') === 0
      ) {
        window.trackGoogleConversion('whatsapp');
        return;
      }
    },
    { capture: true, passive: true }
  );
})();
