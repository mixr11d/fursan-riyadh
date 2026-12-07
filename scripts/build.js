import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const srcDir = path.join(rootDir, 'src');
const pagesDir = path.join(srcDir, 'pages');
const componentsDir = path.join(srcDir, 'components');
const assetsDir = path.join(srcDir, 'assets');
const imagesDir = path.join(rootDir, 'images');
const distDir = path.join(rootDir, 'dist');
const configPath = path.join(srcDir, 'data', 'site-config.json');

const buildVersion = Date.now();
const todayIso = new Date().toISOString().split('T')[0];

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readTextIfExists(filePath, fallback = '') {
  if (fs.existsSync(filePath)) {
    return fs.readFileSync(filePath, 'utf8');
  }
  return fallback;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  ensureDir(dest);
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function encodeImageSpaces(html) {
  return html
    .replace(/(src|content)=("|')([^"']*\/images\/[^"']*)\2/gi, (match, attr, quote, val) => {
      return `${attr}=${quote}${val.replace(/ /g, '%20')}${quote}`;
    })
    .replace(/url\((['"]?)([^)'"]*\/images\/[^)'"]*)\1\)/gi, (match, quote, val) => {
      return `url(${quote}${val.replace(/ /g, '%20')}${quote})`;
    });
}

function activateHeaderLink(headerHtml, pageRoute) {
  if (!pageRoute || pageRoute === '/404.html') {
    return headerHtml;
  }

  const escapedRoute = escapeRegExp(pageRoute);
  const anchorRegex = new RegExp(
    `<a\\b([^>]*?)href=(["'])${escapedRoute}\\2([^>]*)>`,
    'gi'
  );

  return headerHtml.replace(anchorRegex, (fullMatch, beforeHref, quote, afterHref) => {
    const attrs = `${beforeHref} href=${quote}${pageRoute}${quote}${afterHref}`;

    if (/class=(["'])[^"']*\bbrand-logo\b[^"']*\1/i.test(attrs)) {
      return fullMatch;
    }

    let updated = fullMatch;

    if (!/\baria-current\s*=/i.test(updated)) {
      updated = updated.replace(/<a\b/i, '<a aria-current="page"');
    }

    if (/\bclass\s*=\s*(["'])([^"']*)\1/i.test(updated)) {
      updated = updated.replace(/\bclass\s*=\s*(["'])([^"']*)\1/i, (m, q, cls) => {
        const classes = cls.split(/\s+/).filter(Boolean);
        if (!classes.includes('active')) {
          classes.push('active');
        }
        return `class=${q}${classes.join(' ')}${q}`;
      });
    } else {
      updated = updated.replace(/<a\b/i, '<a class="active"');
    }

    return updated;
  });
}

function buildGoogleAdsHead(conversionId) {
  if (!conversionId || !conversionId.startsWith('AW-')) {
    return '';
  }
  const safeId = conversionId.replace(/[^A-Za-z0-9_-]/g, '');
  return [
    `<!-- Google tag (gtag.js) -->`,
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${safeId}"></script>`,
    `<script>`,
    `  window.dataLayer = window.dataLayer || [];`,
    `  function gtag(){dataLayer.push(arguments);}`,
    `  gtag('js', new Date());`,
    `  gtag('config', '${safeId}');`,
    `</script>`
  ].join('\n');
}

function stripDuplicateTrackingScripts(html) {
  return html
    .replace(/<!--\s*Google tag \(gtag\.js\)\s*-->\s*/gi, '')
    .replace(/<script[^>]*src=["']https:\/\/www\.googletagmanager\.com\/gtag\/js[^"']*["'][^>]*>\s*<\/script>\s*/gi, '')
    .replace(/<script[^>]*>[\s\S]*?window\.dataLayer\s*=\s*window\.dataLayer[\s\S]*?gtag\(\s*['"]config['"][\s\S]*?<\/script>\s*/gi, '')
    .replace(/<script[^>]*>[\s\S]*?window\.__TRACKING_CONFIG__\s*=[\s\S]*?<\/script>\s*/gi, '')
    .replace(/<script[^>]*src=["']\/assets\/js\/tracking\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>\s*/gi, '')
    .replace(/<script[^>]*src=["']\/assets\/js\/site\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>\s*/gi, '');
}

function injectTrackingAndCacheBusting(html, config) {
  const conversionId = String(config.googleAds?.conversionId || '').trim();
  const googleAdsHead = buildGoogleAdsHead(conversionId);

  const trackingConfigObj = {
    conversionId: conversionId.startsWith('AW-') ? conversionId : '',
    labels: {
      call: String(config.googleAds?.labels?.call || '').trim(),
      whatsapp: String(config.googleAds?.labels?.whatsapp || '').trim(),
      form_whatsapp: String(config.googleAds?.labels?.form_whatsapp || '').trim()
    },
    whatsappNumber: String(config.whatsappNumber || '').replace(/\D/g, ''),
    whatsappDefaultMessage: String(config.whatsappDefaultMessage || ''),
    excludedPhones: Array.isArray(config.excludedPhones) ? config.excludedPhones : []
  };

  const trackingScripts = [
    `<script>window.__TRACKING_CONFIG__ = ${JSON.stringify(trackingConfigObj)};</script>`,
    `<script src="/assets/js/tracking.js?v=${buildVersion}"></script>`,
    `<script src="/assets/js/site.js?v=${buildVersion}"></script>`
  ].join('\n');

  let output = stripDuplicateTrackingScripts(html);

  if (output.includes('<!-- {{GOOGLE_ADS_HEAD}} -->')) {
    output = output.replaceAll('<!-- {{GOOGLE_ADS_HEAD}} -->', googleAdsHead);
  } else if (googleAdsHead && /<\/head>/i.test(output)) {
    output = output.replace(/<\/head>/i, `${googleAdsHead}\n</head>`);
  }

  if (output.includes('<!-- {{TRACKING_CONFIG}} -->')) {
    output = output.replaceAll('<!-- {{TRACKING_CONFIG}} -->', trackingScripts);
  } else if (/<\/body>/i.test(output)) {
    output = output.replace(/<\/body>/i, `${trackingScripts}\n</body>`);
  }

  output = output.replace(
    /(\/assets\/css\/style\.css)(?:\?v=[^"'\s>]*)?/gi,
    `$1?v=${buildVersion}`
  );

  return output;
}

function replaceConfigTokens(html, config, canonicalUrl, domain) {
  const whatsappNumber = String(config.whatsappNumber || '').replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    String(config.whatsappDefaultMessage || '')
  )}`;

  const devWhatsappNumber = String(config.developer?.whatsappNumber || '').replace(/\D/g, '');
  const devWhatsappUrl = `https://wa.me/${devWhatsappNumber}?text=${encodeURIComponent(
    String(config.developer?.whatsappMessage || '')
  )}`;

  const ogImageFile = String(config.ogImage || 'logo-fursan-riyadh.jpeg').replace(/^\/+/, '');
  const ogImageUrl = `${domain}/${ogImageFile}`;
  const logoPath = String(config.logo || '/images/logo-fursan-riyadh_result.webp');
  const logoUrl = `${domain}${logoPath.startsWith('/') ? '' : '/'}${logoPath}`;

  const tokens = {
    '<!-- {{CANONICAL_URL}} -->': canonicalUrl,
    '{{CANONICAL_URL}}': canonicalUrl,
    '{{DOMAIN}}': domain,
    '{{BUSINESS_NAME}}': String(config.businessName || ''),
    '{{SHORT_NAME}}': String(config.shortName || ''),
    '{{CITY}}': String(config.city || ''),
    '{{TARGET_AREAS}}': String(config.targetAreas || ''),
    '{{DESCRIPTION}}': String(config.description || ''),
    '{{PHONE}}': String(config.phone || ''),
    '{{PHONE_INTL}}': String(config.phoneInternational || ''),
    '{{WHATSAPP_NUMBER}}': whatsappNumber,
    '{{WHATSAPP_URL}}': whatsappUrl,
    '{{FREE_INSPECTION_TEXT}}': String(config.freeInspectionText || ''),
    '{{WARRANTY}}': String(config.warranty || ''),
    '{{LOGO}}': logoPath,
    '{{LOGO_URL}}': logoUrl,
    '{{OG_IMAGE}}': `/${ogImageFile}`,
    '{{OG_IMAGE_URL}}': ogImageUrl,
    '{{THEME_COLOR}}': String(config.themeColor || '#075985'),
    '{{DEV_NAME}}': String(config.developer?.name || ''),
    '{{DEV_WHATSAPP_URL}}': devWhatsappUrl,
    '{{BUILD_VERSION}}': String(buildVersion)
  };

  let result = html;
  for (const [token, value] of Object.entries(tokens)) {
    result = result.replaceAll(token, value);
  }
  return result;
}

function generateSitemap(domain, routes) {
  const urlsXml = routes
    .map((routeObj) => {
      return [
        '  <url>',
        `    <loc>${domain}${routeObj.route}</loc>`,
        `    <lastmod>${todayIso}</lastmod>`,
        `    <changefreq>${routeObj.changefreq}</changefreq>`,
        `    <priority>${routeObj.priority}</priority>`,
        '  </url>'
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urlsXml,
    '</urlset>',
    ''
  ].join('\n');
}

function build() {
  if (!fs.existsSync(configPath)) {
    throw new Error(`Missing config file: ${configPath}`);
  }

  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const domain = String(config.domain || '').trim().replace(/\/+$/, '');

  fs.rmSync(distDir, { recursive: true, force: true });
  ensureDir(distDir);

  const rawHeader = readTextIfExists(path.join(componentsDir, 'header.html'));
  const rawFooter = readTextIfExists(path.join(componentsDir, 'footer.html'));
  const rawFloating = readTextIfExists(path.join(componentsDir, 'floating-buttons.html'));

  copyDirRecursive(imagesDir, path.join(distDir, 'images'));
  copyDirRecursive(assetsDir, path.join(distDir, 'assets'));

  const ogImageFile = String(config.ogImage || 'logo-fursan-riyadh.jpeg').replace(/^\/+/, '');
  const ogFromRoot = path.join(rootDir, ogImageFile);
  const ogFromImages = path.join(imagesDir, ogImageFile);
  const ogDest = path.join(distDir, ogImageFile);

  if (fs.existsSync(ogFromRoot)) {
    fs.copyFileSync(ogFromRoot, ogDest);
  } else if (fs.existsSync(ogFromImages)) {
    fs.copyFileSync(ogFromImages, ogDest);
  } else {
    console.warn(`Warning: OG image "${ogImageFile}" was not found in project root or images/.`);
  }

  for (const staticFile of ['robots.txt', '_headers', '_redirects']) {
    const srcFile = path.join(rootDir, staticFile);
    if (fs.existsSync(srcFile)) {
      fs.copyFileSync(srcFile, path.join(distDir, staticFile));
    }
  }

  if (!fs.existsSync(pagesDir)) {
    throw new Error(`Missing pages directory: ${pagesDir}`);
  }

  const pageFiles = fs
    .readdirSync(pagesDir)
    .filter((file) => file.endsWith('.html'))
    .sort();

  const sitemapRoutes = [];

  for (const fileName of pageFiles) {
    const slug = fileName.replace(/\.html$/i, '');
    const pageSrcPath = path.join(pagesDir, fileName);
    let pageHtml = fs.readFileSync(pageSrcPath, 'utf8');

    let routePath;
    let outFilePath;

    if (slug === 'index') {
      routePath = '/';
      outFilePath = path.join(distDir, 'index.html');
      sitemapRoutes.push({ route: '/', changefreq: 'weekly', priority: '1.0' });
    } else if (slug === '404') {
      routePath = '/404.html';
      outFilePath = path.join(distDir, '404.html');
    } else {
      routePath = `/${slug}/`;
      outFilePath = path.join(distDir, slug, 'index.html');
      const isInfoPage = slug === 'about' || slug === 'contact';
      sitemapRoutes.push({
        route: routePath,
        changefreq: 'monthly',
        priority: isInfoPage ? '0.7' : '0.9'
      });
    }

    const canonicalUrl = `${domain}${routePath}`;
    const activeHeader = activateHeaderLink(rawHeader, routePath);

    pageHtml = pageHtml
      .replaceAll('<!-- {{HEADER}} -->', activeHeader)
      .replaceAll('<!-- {{FOOTER}} -->', rawFooter)
      .replaceAll('<!-- {{FLOATING_BUTTONS}} -->', rawFloating);

    pageHtml = replaceConfigTokens(pageHtml, config, canonicalUrl, domain);
    pageHtml = injectTrackingAndCacheBusting(pageHtml, config);
    pageHtml = encodeImageSpaces(pageHtml);

    ensureDir(path.dirname(outFilePath));
    fs.writeFileSync(outFilePath, pageHtml, 'utf8');
  }

  const sitemapXml = generateSitemap(domain, sitemapRoutes);
  fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');

  console.log(
    `Build completed successfully (v=${buildVersion}): ${pageFiles.length} pages generated in dist/.`
  );
}

build();
