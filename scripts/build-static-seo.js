#!/usr/bin/env node
/**
 * ==========================================================================
 * CÉREBROS BINÁRIOS — Gerador Estático e SEO (Padrão Saúde In Loco)
 * --------------------------------------------------------------------------
 * Lê `data/site-data.json` como fonte única de verdade e executa:
 * 1. Validação dos artigos e verificação das imagens em `assets/img/*.jpg`.
 * 2. Sincronização automática de `articles.js` (compatibilidade com front e admin.html).
 * 3. Injeção/atualização de tags SEO, canonical e Open Graph em index/artigo/categoria/admin.
 * 4. Geração de páginas estáticas SEO em `artigos/<slug>.html` e `editorias/<slug>.html`.
 * 5. Geração de `sitemap.xml` e `robots.txt`.
 * ==========================================================================
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'data', 'site-data.json');
const NEW_ARTICLE_PATH = path.join(ROOT, 'data', 'novo-artigo.json');

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
}

function ingestNewArticles(data, { inputPath = NEW_ARTICLE_PATH, dataPath = DATA_PATH, rootDir = ROOT } = {}) {
  if (!fs.existsSync(inputPath)) return 0;
  const raw = fs.readFileSync(inputPath, 'utf8').trim();
  if (!raw || raw === '{}' || raw === '[]') return 0;

  const parsed = JSON.parse(raw);
  const incoming = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.articles)
      ? parsed.articles
      : [parsed];

  if (!incoming.length) return 0;

  let imported = 0;
  for (const item of incoming) {
    if (!item || typeof item !== 'object' || !item.title) {
      throw new Error('Artigo inválido em data/novo-artigo.json: campo "title" é obrigatório.');
    }

    const slug = slugify(item.slug || item.title);
    const catSlug = item.category || 'ia';
    const catLabel = item.categoryLabel || (data.categories[catSlug] && data.categories[catSlug].label) || catSlug.toUpperCase();
    const image = item.image || `assets/img/${slug}.jpg`;

    if (!/^[a-z0-9-]+\.jpg$/.test(path.basename(image))) {
      throw new Error(`Imagem em novo-artigo.json fora do padrão minúsculo .jpg: ${image}`);
    }
    const imgFullPath = path.join(rootDir, image);
    if (!fs.existsSync(imgFullPath) || fs.statSync(imgFullPath).size === 0) {
      throw new Error(`Imagem não encontrada para novo artigo (${image}). Salve o arquivo em ${image} antes de rodar o build.`);
    }

    const bySlugIdx = data.articles.findIndex((a) => a.slug === slug);
    const maxId = data.articles.reduce((max, a) => Math.max(max, Number(a.id) || 0), 0);
    const requestedId = Number(item.id) || 0;
    const idCollision = data.articles.some((a, idx) => idx !== bySlugIdx && Number(a.id) === requestedId);

    const normalized = {
      id: bySlugIdx >= 0
        ? data.articles[bySlugIdx].id
        : (requestedId > 0 && !idCollision ? requestedId : maxId + 1),
      slug,
      title: item.title.trim(),
      summary: (item.summary || '').trim(),
      category: catSlug,
      categoryLabel: catLabel,
      author: (item.author || 'Davi Costa — Coordenação editorial').trim(),
      date: (item.date || '05 dez 2026').trim(),
      isoDate: item.isoDate || new Date().toISOString().slice(0, 10),
      readTime: (item.readTime || '5 min').trim(),
      image,
      imageAlt: (item.imageAlt || item.title).trim(),
      imageCaption: (item.imageCaption || item.summary || item.title).trim(),
      featured: Boolean(item.featured),
      editorialPick: item.editorialPick !== undefined ? Boolean(item.editorialPick) : true,
      mostReadRank: Number(item.mostReadRank) || 0,
      isEntenda: Boolean(item.isEntenda),
      ...(item.noindex ? { noindex: true } : {}),
      sources: Array.isArray(item.sources) ? item.sources : [],
      content: String(item.content || '').trim()
    };

    if (bySlugIdx >= 0) {
      data.articles[bySlugIdx] = normalized;
    } else {
      data.articles.push(normalized);
    }
    imported++;
  }

  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.unlinkSync(inputPath);
  console.log(`Sincronizado(s) ${imported} artigo(s) de ${path.basename(inputPath)} para data/site-data.json (arquivo de entrada limpo).`);
  return imported;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeUrl(base, rel) {
  const cleanBase = String(base || '').replace(/\/+$/, '');
  const cleanRel = String(rel || '').replace(/^\/+/, '');
  return cleanRel ? `${cleanBase}/${cleanRel}` : `${cleanBase}/`;
}

function validateData(data) {
  if (!data || !data.site || !data.categories || !Array.isArray(data.articles)) {
    throw new Error('Estrutura inválida em data/site-data.json.');
  }

  const seenIds = new Set();
  const seenSlugs = new Set();

  for (const art of data.articles) {
    const required = ['id', 'slug', 'title', 'summary', 'category', 'categoryLabel', 'author', 'date', 'readTime', 'image', 'imageAlt', 'imageCaption', 'content'];
    for (const field of required) {
      if (!art[field]) {
        throw new Error(`Artigo #${art.id || '?'} sem campo obrigatório: ${field}`);
      }
    }
    if (seenIds.has(art.id)) throw new Error(`ID duplicado: ${art.id}`);
    if (seenSlugs.has(art.slug)) throw new Error(`Slug duplicado: ${art.slug}`);
    seenIds.add(art.id);
    seenSlugs.add(art.slug);

    if (!/^[a-z0-9-]+\.jpg$/.test(path.basename(art.image))) {
      throw new Error(`Imagem fora do padrão minúsculo .jpg: ${art.image}`);
    }
    const imgPath = path.join(ROOT, art.image);
    if (!fs.existsSync(imgPath) || fs.statSync(imgPath).size === 0) {
      throw new Error(`Imagem ausente ou vazia: ${art.image}`);
    }
  }
}

function syncArticlesJs(data) {
  const header = `/* ==========================================================================\n   CÉREBROS BINÁRIOS — Base de Artigos (Sincronizada de data/site-data.json)\n   --------------------------------------------------------------------------\n   ARQUIVO GERADO AUTOMATICAMENTE POR scripts/build-static-seo.js\n   Edite data/site-data.json e rode \`node scripts/build-static-seo.js\`.\n   ========================================================================== */\n\n`;
  const body = `window.SITE_META = ${JSON.stringify(data.site, null, 2)};\n\nwindow.CATEGORIES = ${JSON.stringify(data.categories, null, 2)};\n\nwindow.ARTICLES = ${JSON.stringify(data.articles, null, 2)};\n`;
  fs.writeFileSync(path.join(ROOT, 'articles.js'), header + body, 'utf8');
}

function buildSeoHeadBlock({ title, description, canonicalUrl, imageUrl, type = 'website', siteName, robots = 'index, follow', jsonLd = null }) {
  const lines = [
    '  <!-- SEO_START -->',
    '  <meta name="google-site-verification" content="E3MhPeAOnoSvMvtfs7tzJWgLgCm9q9fCzk8M3m51i50" />',
    `  <meta name="robots" content="${escapeHtml(robots)}">`,
    `  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">`,
    `  <meta property="og:locale" content="pt_BR">`,
    `  <meta property="og:type" content="${escapeHtml(type)}">`,
    `  <meta property="og:site_name" content="${escapeHtml(siteName)}">`,
    `  <meta property="og:title" content="${escapeHtml(title)}">`,
    `  <meta property="og:description" content="${escapeHtml(description)}">`,
    `  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">`,
    `  <meta property="og:image" content="${escapeHtml(imageUrl)}">`,
    `  <meta name="twitter:card" content="summary_large_image">`,
    `  <meta name="twitter:title" content="${escapeHtml(title)}">`,
    `  <meta name="twitter:description" content="${escapeHtml(description)}">`,
    `  <meta name="twitter:image" content="${escapeHtml(imageUrl)}">`
  ];
  if (jsonLd) {
    lines.push(`  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`);
  }
  lines.push('  <!-- SEO_END -->');
  return lines.join('\n');
}

function injectSeoBlock(htmlPath, seoBlock) {
  let html = fs.readFileSync(htmlPath, 'utf8');
  const blockRegex = /\s*<!-- SEO_START -->[\s\S]*?<!-- SEO_END -->/;
  if (blockRegex.test(html)) {
    html = html.replace(blockRegex, '\n' + seoBlock);
  } else {
    html = html.replace('</head>', `${seoBlock}\n</head>`);
  }
  fs.writeFileSync(htmlPath, html, 'utf8');
}

function renderHeader(prefix = '') {
  return `  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="${prefix}index.html" aria-label="Cérebros Binários — Página inicial">
        <img class="brand-logo" src="${prefix}assets/img/logo-circular-laranja.jpg" alt="Cérebros Binários" width="96" height="96">
      </a>

      <nav class="main-nav" aria-label="Editorias principais">
        <ul class="nav-list">
          <li><a class="nav-link animated-link" href="${prefix}categoria.html?c=ia">IA</a></li>
          <li><a class="nav-link animated-link" href="${prefix}categoria.html?c=ciencia">Ciência</a></li>
          <li><a class="nav-link animated-link" href="${prefix}categoria.html?c=gadgets">Gadgets</a></li>
          <li><a class="nav-link animated-link" href="${prefix}categoria.html?c=seguranca">Segurança</a></li>
          <li><a class="nav-link animated-link" href="${prefix}categoria.html?c=cultura-digital">Cultura Digital</a></li>
          <li><a class="nav-link animated-link" href="${prefix}categoria.html?c=futuro">Futuro</a></li>
          <li><a class="nav-link animated-link" href="${prefix}categoria.html?c=entenda">Entenda</a></li>
        </ul>
      </nav>

      <div class="header-actions">
        <button class="icon-btn" id="search-toggle" type="button" aria-expanded="false" aria-controls="search-drawer" aria-label="Abrir busca">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <circle cx="11" cy="11" r="7"/>
            <path d="M20 20L16.2 16.2"/>
          </svg>
        </button>

        <button class="icon-btn" id="theme-toggle" type="button" aria-pressed="false" aria-label="Alternar modo escuro">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>
          </svg>
        </button>

        <a class="btn btn-accent header-newsletter-btn" href="#newsletter">Newsletter</a>

        <button class="icon-btn mobile-menu-toggle" id="menu-toggle" type="button" aria-expanded="false" aria-controls="mobile-menu" aria-label="Abrir menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <path d="M4 7H20M4 12H20M4 17H20"/>
          </svg>
        </button>
      </div>
    </div>

    <div class="search-drawer" id="search-drawer" hidden>
      <div class="container">
        <form class="search-form" role="search" onsubmit="return false;">
          <label class="sr-only" for="search-input">Buscar artigos</label>
          <input class="search-input" id="search-input" type="search" placeholder="Busque por IA, quântica, passkeys, NPU..." autocomplete="off">
        </form>
        <div class="search-results" id="search-results" aria-live="polite"></div>
      </div>
    </div>

    <div class="mobile-menu" id="mobile-menu" hidden>
      <ul class="mobile-nav-list">
        <li><a class="mobile-nav-link" href="${prefix}categoria.html?c=ia">IA</a></li>
        <li><a class="mobile-nav-link" href="${prefix}categoria.html?c=ciencia">Ciência</a></li>
        <li><a class="mobile-nav-link" href="${prefix}categoria.html?c=gadgets">Gadgets</a></li>
        <li><a class="mobile-nav-link" href="${prefix}categoria.html?c=seguranca">Segurança</a></li>
        <li><a class="mobile-nav-link" href="${prefix}categoria.html?c=cultura-digital">Cultura Digital</a></li>
        <li><a class="mobile-nav-link" href="${prefix}categoria.html?c=futuro">Futuro</a></li>
        <li><a class="mobile-nav-link" href="${prefix}categoria.html?c=entenda">Entenda</a></li>
      </ul>
      <a class="btn btn-accent" href="#newsletter">Assinar Newsletter</a>
    </div>
  </header>`;
}

function renderFooter(prefix = '', email = 'redacao@cerebrosbinarios.com.br') {
  return `  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a class="brand" href="${prefix}index.html" aria-label="Cérebros Binários — Página inicial">
        <img class="brand-logo" src="${prefix}assets/img/logo-circular-laranja.jpg" alt="Cérebros Binários" width="96" height="96">
      </a>
          <p style="color: #BDBDBD; max-width: 34ch; margin-top: 1rem;">
            Radar contínuo de inteligência artificial, ciência aplicada e tecnologia para mentes que acompanham o futuro em tempo real.
          </p>
        </div>

        <div>
          <h3 class="footer-heading">Editorias</h3>
          <ul class="footer-links">
            <li><a href="${prefix}categoria.html?c=ia">IA</a></li>
            <li><a href="${prefix}categoria.html?c=ciencia">Ciência</a></li>
            <li><a href="${prefix}categoria.html?c=gadgets">Gadgets</a></li>
            <li><a href="${prefix}categoria.html?c=seguranca">Segurança</a></li>
            <li><a href="${prefix}categoria.html?c=cultura-digital">Cultura Digital</a></li>
            <li><a href="${prefix}categoria.html?c=futuro">Futuro</a></li>
            <li><a href="${prefix}categoria.html?c=entenda">Entenda</a></li>
          </ul>
        </div>


        <div>
          <h3 class="footer-heading">Institucional</h3>
          <ul class="footer-links">
            <li><a href="${prefix}sobre.html">Sobre o portal</a></li>
            <li><a href="${prefix}contato.html">Contato</a></li>
            <li><a href="${prefix}privacidade.html">Política de Privacidade</a></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <span>© 2026 Cérebros Binários. Todos os direitos reservados.</span>
      </div>
    </div>
  </footer>`;
}

function renderCardHtml(art, prefix = '') {
  return `          <article class="card">
            <a href="${prefix}artigo.html?id=${art.id}" class="card-media" aria-label="${escapeHtml(art.title)}">
              <img src="${prefix}${escapeHtml(art.image)}" alt="${escapeHtml(art.imageAlt)}" loading="lazy" width="640" height="360">
              <span class="tag">${escapeHtml(art.categoryLabel)}</span>
            </a>
            <div class="card-body">
              <h3 class="card-title">
                <a class="animated-link" href="${prefix}artigo.html?id=${art.id}">${escapeHtml(art.title)}</a>
              </h3>
              <p class="card-excerpt">${escapeHtml(art.summary)}</p>
              <div class="card-meta">${escapeHtml(art.date)} · ${escapeHtml(art.readTime)}</div>
            </div>
          </article>`;
}

function renderArticleSourcesHtml(art) {
  const sources = Array.isArray(art.sources) ? art.sources : [];
  if (!sources.length) return '';
  const items = sources
    .map((src) => {
      const langTag = src.lang === 'pt-BR' ? 'pt-BR' : 'referência internacional';
      const linkHtml = src.url
        ? ` (<a class="animated-link" href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">acessar publicação</a>)`
        : '';
      return `          <li><strong>${escapeHtml(src.name)}</strong> (${langTag}) — ${escapeHtml(src.topic)}${linkHtml}</li>`;
    })
    .join('\n');

  return `      <aside class="article-sources" aria-labelledby="titulo-fontes">
        <h2 class="article-sources-title" id="titulo-fontes">Fontes de Origem</h2>
        <p class="article-sources-lead">Conteúdo original produzido pelo portal <strong>Cérebros Binários</strong>, sob coordenação editorial de Davi Costa, a partir das seguintes referências técnicas e científicas:</p>
        <ul class="article-sources-list">
${items}
        </ul>
      </aside>`;
}

function generateStaticArticlePages(data) {
  const dir = path.join(ROOT, 'artigos');
  fs.mkdirSync(dir, { recursive: true });

  for (const art of data.articles) {
    const canonicalUrl = normalizeUrl(data.site.url, `artigos/${art.slug}.html`);
    const imageUrl = normalizeUrl(data.site.url, art.image);
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: art.title,
      description: art.summary,
      image: [imageUrl],
      datePublished: art.isoDate || '2026-11-28',
      author: [{ '@type': 'Person', name: 'Davi Costa', jobTitle: 'Coordenação editorial' }],
      publisher: { '@type': 'Organization', name: data.site.name }
    };

    const seoBlock = buildSeoHeadBlock({
      title: `${art.title} — ${data.site.name}`,
      description: art.summary,
      canonicalUrl,
      imageUrl,
      type: 'article',
      siteName: data.site.name,
      robots: art.noindex ? 'noindex, follow' : 'index, follow',
      jsonLd
    });

    const sameCat = data.articles.filter((a) => !a.noindex && a.category === art.category && a.id !== art.id);
    const others = data.articles.filter((a) => !a.noindex && a.category !== art.category && a.id !== art.id);
    const related = [...sameCat, ...others].slice(0, 3);
    const entendaGuides = data.articles.filter(
      (a) => !a.noindex && a.isEntenda && a.id !== art.id && !sameCat.slice(0, 2).some((s) => s.id === a.id)
    );
    const lateralItems = [...sameCat.slice(0, 2), ...entendaGuides.slice(0, 2)].slice(0, 4);

    const noindexIds = new Set(data.articles.filter((a) => a.noindex).map((a) => String(a.id)));
    art.content = art.content.replace(/<a\b[^>]*href="artigo\.html\?id=(\d+)"[^>]*>([\s\S]*?)<\/a>/gi,
      (full, id, inner) => (noindexIds.has(id) ? inner : full));
    let secIndex = 0;
    const tocHeadings = [];
    const preparedContent = art.content
      .replace(/href="(artigo\.html|categoria\.html|sobre\.html|contato\.html|privacidade\.html)/g, 'href="../$1')
      .replace(/<h2(\b[^>]*)>([\s\S]*?)<\/h2>/gi, (full, attrs, inner) => {
        secIndex++;
        const idMatch = attrs.match(/\bid="([^"]+)"/i);
        const secId = idMatch ? idMatch[1] : `secao-${secIndex}`;
        const plainTitle = inner.replace(/<[^>]+>/g, '').trim();
        tocHeadings.push({ id: secId, title: plainTitle });
        const nextAttrs = idMatch ? attrs : `${attrs} id="${secId}"`;
        return `<h2${nextAttrs}>${inner}</h2>`;
      });

    const tocHtml = tocHeadings.length >= 2
      ? `          <div class="sidebar-panel sidebar-panel--accent" id="article-toc-panel">
            <h2 class="sidebar-heading">Neste artigo</h2>
            <ol class="article-toc-list" id="article-toc-list">
${tocHeadings.map((h, i) => `              <li><a class="article-toc-link" href="#${escapeHtml(h.id)}"><span class="article-toc-num">0${i + 1}</span><span>${escapeHtml(h.title)}</span></a></li>`).join('\n')}
            </ol>
          </div>`
      : '';

    const lateralHtml = lateralItems
      .map((item) => `              <li class="sidebar-related-item">
                <span class="tag">${item.isEntenda ? 'Entenda' : escapeHtml(item.categoryLabel)}</span>
                <h3 class="sidebar-related-title"><a class="animated-link" href="../artigo.html?id=${item.id}">${escapeHtml(item.title)}</a></h3>
                <div class="card-meta">${escapeHtml(item.readTime)} · ${escapeHtml(item.date)}</div>
              </li>`)
      .join('\n');

    const shareUrl = encodeURIComponent(canonicalUrl);
    const shareTitle = encodeURIComponent(art.title);

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(art.title)} — ${escapeHtml(data.site.name)}</title>
  <meta name="description" content="${escapeHtml(art.summary)}">
${seoBlock}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../style.css">
</head>
<body>
  <div class="reading-progress" id="reading-progress" role="progressbar" aria-label="Progresso de leitura" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>
  <a class="skip-link" href="#conteudo-principal">Pular para o artigo</a>

${renderHeader('../')}

  <main id="conteudo-principal">
    <article class="container">
      <div class="article-layout">
        <div class="article-main">
          <header class="article-header">
            <a class="tag" href="../categoria.html?c=${escapeHtml(art.category)}">${escapeHtml(art.categoryLabel)}</a>
            <h1 class="article-title">${escapeHtml(art.title)}</h1>
            <p class="article-deck">${escapeHtml(art.summary)}</p>
            <div class="meta-line">
              <span>Por ${escapeHtml(art.author)}</span>
              <span>·</span>
              <span>${escapeHtml(art.date)}</span>
              <span>·</span>
              <span>${escapeHtml(art.readTime)} de leitura</span>
            </div>
          </header>

          <figure class="article-cover">
            <img src="../${escapeHtml(art.image)}" alt="${escapeHtml(art.imageAlt)}" width="1200" height="675">
            <figcaption class="media-caption">${escapeHtml(art.imageCaption)}</figcaption>
          </figure>

          <div class="article-body">
            ${preparedContent}
          </div>

${renderArticleSourcesHtml(art)}

          <div class="share-bar" aria-label="Compartilhar artigo">
            <span class="share-label">Compartilhar:</span>
            <button class="btn btn-outline" id="copy-link-btn" type="button">Copiar link</button>
            <a class="btn btn-outline" href="https://wa.me/?text=${shareTitle}%20${shareUrl}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a class="btn btn-outline" href="https://twitter.com/intent/tweet?text=${shareTitle}&url=${shareUrl}" target="_blank" rel="noopener noreferrer">X</a>
            <a class="btn btn-outline" href="https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <span id="copy-feedback" class="card-meta" aria-live="polite"></span>
          </div>
        </div>

        <aside class="article-sidebar" aria-label="Apoio editorial">
${tocHtml}
          <div class="sidebar-panel" id="article-sidebar-related">
            <h2 class="sidebar-heading">Na editoria &amp; Guias Entenda</h2>
            <ul class="sidebar-related-list" id="sidebar-related-list">
${lateralHtml}
            </ul>
          </div>

          <div class="ad-slot-editorial" aria-hidden="true"></div>
        </aside>
      </div>
    </article>

    <section class="section" aria-labelledby="titulo-leia-tambem">
      <div class="container">
        <div class="section-header">
          <h2 class="section-title" id="titulo-leia-tambem">Leia também</h2>
          <a class="section-link animated-link" href="../categoria.html?c=${escapeHtml(art.category)}">Mais em ${escapeHtml(art.categoryLabel)}</a>
        </div>
        <div class="grid-3">
${related.map((r) => renderCardHtml(r, '../')).join('\n')}
        </div>
      </div>
    </section>

    <section class="newsletter-section" id="newsletter" aria-labelledby="titulo-newsletter">
      <div class="container newsletter-box">
        <div>
          <span class="tag">Edição Semanal</span>
          <h2 class="newsletter-title" id="titulo-newsletter">Tecnologia sem ruído direto na sua caixa de entrada.</h2>
          <p class="newsletter-desc">Toda terça-feira, uma curadoria direta sobre inteligência artificial, ciência aplicada e cultura digital. Zero spam.</p>
        </div>
        <form class="newsletter-form" id="newsletter-form" name="newsletter" method="POST" data-netlify="true" netlify-honeypot="bot-field" novalidate>
          <input type="hidden" name="form-name" value="newsletter">
          <input type="hidden" name="destino" value="bwempreendimentosdigitais@gmail.com">
          <p class="sr-only"><label>Não preencha: <input name="bot-field"></label></p>
          <label class="sr-only" for="newsletter-email">Seu melhor e-mail</label>
          <div class="newsletter-input-row">
            <input class="newsletter-input" id="newsletter-email" name="email" type="email" placeholder="voce@exemplo.com.br" required>
            <button class="btn btn-accent" type="submit">Assinar grátis</button>
          </div>
          <p class="newsletter-feedback" id="newsletter-feedback" role="status" aria-live="polite"></p>
        </form>
      </div>
    </section>
  </main>

${renderFooter('../', data.site.email)}

  <script src="../articles.js"></script>
  <script src="../script.js"></script>
</body>
</html>
`;

    fs.writeFileSync(path.join(dir, `${art.slug}.html`), html, 'utf8');
  }
}

function generateStaticCategoryPages(data) {
  const dir = path.join(ROOT, 'editorias');
  fs.mkdirSync(dir, { recursive: true });

  for (const cat of Object.values(data.categories)) {
    const canonicalUrl = normalizeUrl(data.site.url, `editorias/${cat.slug}.html`);
    const imageUrl = normalizeUrl(data.site.url, data.site.defaultOgImage);
    const sortedArticles = [...data.articles].sort(
      (a, b) => (b.isoDate || '').localeCompare(a.isoDate || '') || Number(b.id) - Number(a.id)
    );
    const items = cat.slug === 'entenda'
      ? sortedArticles.filter((a) => !a.noindex && a.isEntenda)
      : sortedArticles.filter((a) => !a.noindex && a.category === cat.slug);

    const seoBlock = buildSeoHeadBlock({
      title: `${cat.label} — ${data.site.name}`,
      description: cat.description,
      canonicalUrl,
      imageUrl,
      type: 'website',
      siteName: data.site.name
    });

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(cat.label)} — ${escapeHtml(data.site.name)}</title>
  <meta name="description" content="${escapeHtml(cat.description)}">
${seoBlock}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../style.css">
</head>
<body>
  <a class="skip-link" href="#conteudo-principal">Pular para a lista de artigos</a>

${renderHeader('../')}

  <main id="conteudo-principal">
    <div class="container">
      <header class="category-hero">
        <span class="tag">Editoria</span>
        <h1 class="category-hero-title">${escapeHtml(cat.label)}</h1>
        <p class="category-hero-desc">${escapeHtml(cat.description)}</p>
      </header>

      <section aria-label="Artigos da editoria" style="padding-bottom: 3.5rem;">
        <div class="grid-3">
${items.map((a) => renderCardHtml(a, '../')).join('\n')}
        </div>
      </section>
    </div>

    <section class="newsletter-section" id="newsletter" aria-labelledby="titulo-newsletter">
      <div class="container newsletter-box">
        <div>
          <span class="tag">Edição Semanal</span>
          <h2 class="newsletter-title" id="titulo-newsletter">Tecnologia sem ruído direto na sua caixa de entrada.</h2>
          <p class="newsletter-desc">Toda terça-feira, uma curadoria direta sobre inteligência artificial, ciência aplicada e cultura digital. Zero spam.</p>
        </div>
        <form class="newsletter-form" id="newsletter-form" name="newsletter" method="POST" data-netlify="true" netlify-honeypot="bot-field" novalidate>
          <input type="hidden" name="form-name" value="newsletter">
          <input type="hidden" name="destino" value="bwempreendimentosdigitais@gmail.com">
          <p class="sr-only"><label>Não preencha: <input name="bot-field"></label></p>
          <label class="sr-only" for="newsletter-email">Seu melhor e-mail</label>
          <div class="newsletter-input-row">
            <input class="newsletter-input" id="newsletter-email" name="email" type="email" placeholder="voce@exemplo.com.br" required>
            <button class="btn btn-accent" type="submit">Assinar grátis</button>
          </div>
          <p class="newsletter-feedback" id="newsletter-feedback" role="status" aria-live="polite"></p>
        </form>
      </div>
    </section>
  </main>

${renderFooter('../', data.site.email)}

  <script src="../articles.js"></script>
  <script src="../script.js"></script>
</body>
</html>
`;

    fs.writeFileSync(path.join(dir, `${cat.slug}.html`), html, 'utf8');
  }
}

function generateSitemapAndRobots(data) {
  const urls = [
    { loc: normalizeUrl(data.site.url, ''), lastmod: '2026-12-18', priority: '1.0' },
    { loc: normalizeUrl(data.site.url, 'sobre.html'), lastmod: '2026-12-18', priority: '0.6' },
    { loc: normalizeUrl(data.site.url, 'contato.html'), lastmod: '2026-12-18', priority: '0.6' },
    { loc: normalizeUrl(data.site.url, 'privacidade.html'), lastmod: '2026-12-18', priority: '0.5' }
  ];

  for (const cat of Object.values(data.categories)) {
    urls.push({
      loc: normalizeUrl(data.site.url, `editorias/${cat.slug}.html`),
      lastmod: '2026-12-18',
      priority: '0.8'
    });
  }

  for (const art of data.articles.filter((a) => !a.noindex)) {
    urls.push({
      loc: normalizeUrl(data.site.url, `artigos/${art.slug}.html`),
      lastmod: art.isoDate || '2026-11-28',
      priority: '0.9'
    });
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    <lastmod>${escapeHtml(u.lastmod)}</lastmod>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap, 'utf8');

  const robots = `User-agent: *
Allow: /
Disallow: /admin.html

Sitemap: ${normalizeUrl(data.site.url, 'sitemap.xml')}
`;
  fs.writeFileSync(path.join(ROOT, 'robots.txt'), robots, 'utf8');
}

function main() {
  const raw = fs.readFileSync(DATA_PATH, 'utf8');
  const data = JSON.parse(raw);

  ingestNewArticles(data);
  validateData(data);
  syncArticlesJs(data);

  const ogImage = normalizeUrl(data.site.url, data.site.defaultOgImage);
  injectSeoBlock(
    path.join(ROOT, 'index.html'),
    buildSeoHeadBlock({
      title: `${data.site.name} — ${data.site.tagline}`,
      description: data.site.description,
      canonicalUrl: normalizeUrl(data.site.url, ''),
      imageUrl: ogImage,
      siteName: data.site.name,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: data.site.name,
        url: normalizeUrl(data.site.url, '')
      }
    })
  );

  injectSeoBlock(
    path.join(ROOT, 'artigo.html'),
    buildSeoHeadBlock({
      title: `Artigo — ${data.site.name}`,
      description: data.site.description,
      canonicalUrl: normalizeUrl(data.site.url, 'artigo.html'),
      imageUrl: ogImage,
      type: 'article',
      siteName: data.site.name
    })
  );

  injectSeoBlock(
    path.join(ROOT, 'categoria.html'),
    buildSeoHeadBlock({
      title: `Editoria — ${data.site.name}`,
      description: data.site.description,
      canonicalUrl: normalizeUrl(data.site.url, 'categoria.html'),
      imageUrl: ogImage,
      siteName: data.site.name
    })
  );

  injectSeoBlock(
    path.join(ROOT, 'sobre.html'),
    buildSeoHeadBlock({
      title: `Sobre o Portal — ${data.site.name}`,
      description: `Conheça a proposta editorial, a coordenação de Davi Costa e as editorias do portal ${data.site.name}.`,
      canonicalUrl: normalizeUrl(data.site.url, 'sobre.html'),
      imageUrl: ogImage,
      siteName: data.site.name
    })
  );

  injectSeoBlock(
    path.join(ROOT, 'contato.html'),
    buildSeoHeadBlock({
      title: `Contato — ${data.site.name}`,
      description: `Canais oficiais de contato do portal ${data.site.name} com Davi Costa.`,
      canonicalUrl: normalizeUrl(data.site.url, 'contato.html'),
      imageUrl: ogImage,
      siteName: data.site.name
    })
  );

  injectSeoBlock(
    path.join(ROOT, 'privacidade.html'),
    buildSeoHeadBlock({
      title: `Política de Privacidade — ${data.site.name}`,
      description: `Política de Privacidade do portal ${data.site.name} em conformidade com a LGPD.`,
      canonicalUrl: normalizeUrl(data.site.url, 'privacidade.html'),
      imageUrl: ogImage,
      siteName: data.site.name
    })
  );

  injectSeoBlock(
    path.join(ROOT, 'admin.html'),
    buildSeoHeadBlock({
      title: `Painel Editorial — ${data.site.name}`,
      description: 'Painel de criação, edição e exportação de artigos.',
      canonicalUrl: normalizeUrl(data.site.url, 'admin.html'),
      imageUrl: ogImage,
      siteName: data.site.name,
      robots: 'noindex, nofollow'
    })
  );

  generateStaticArticlePages(data);
  generateStaticCategoryPages(data);
  generateSitemapAndRobots(data);

  console.log(
    `Build SEO concluído: ${data.articles.length} artigos, ${Object.keys(data.categories).length} editorias, sitemap.xml e robots.txt atualizados.`
  );
}

if (require.main === module) {
  main();
}

module.exports = { ingestNewArticles, validateData, slugify };
