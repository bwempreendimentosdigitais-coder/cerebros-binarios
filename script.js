/* ==========================================================================
   CÉREBROS BINÁRIOS — Script Principal
   Controla tema escuro, busca em tempo real, newsletter e renderização das
   páginas inicial, de artigo e de editoria.
   ========================================================================== */

(function () {
  'use strict';

  const customArticles = JSON.parse(localStorage.getItem('cb-custom-articles') || '[]');
  const ARTICLES = [...customArticles, ...(window.ARTICLES || [])];
  const VISIBLE_ARTICLES = ARTICLES.filter((a) => !a.noindex);
  const ARTICLES_BY_RECENCY = [...VISIBLE_ARTICLES].sort(
    (a, b) => (b.isoDate || '').localeCompare(a.isoDate || '') || Number(b.id) - Number(a.id)
  );
  const CATEGORIES = window.CATEGORIES || {};
  const BASE_PREFIX = /\/(artigos|editorias)\//.test(window.location.pathname) ? '../' : '';

  function resolveAsset(src) {
    const val = String(src || '');
    if (!val || /^(https?:|data:|\/)/i.test(val)) return val;
    return BASE_PREFIX + val;
  }

  /* ------------------------------------------------------------------------
     Utilitários
     ------------------------------------------------------------------------ */
  function normalizeText(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text || '');
    return div.innerHTML;
  }

  function createArticleCard(article, options = {}) {
    const showExcerpt = options.showExcerpt !== false;
    const url = `${BASE_PREFIX}artigo.html?id=${article.id}`;
    const imgSrc = resolveAsset(article.image);
    return `
      <article class="card">
        <a href="${url}" class="card-media" aria-label="${escapeHtml(article.title)}">
          <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(article.imageAlt)}" loading="lazy" width="640" height="360">
          <span class="tag">${escapeHtml(article.categoryLabel)}</span>
        </a>
        <div class="card-body">
          <h3 class="card-title">
            <a class="animated-link" href="${url}">${escapeHtml(article.title)}</a>
          </h3>
          ${showExcerpt ? `<p class="card-excerpt">${escapeHtml(article.summary)}</p>` : ''}
          <div class="card-meta">${escapeHtml(article.date)} · ${escapeHtml(article.readTime)}</div>
        </div>
      </article>
    `;
  }

  /* ------------------------------------------------------------------------
     1. Modo Escuro (Theme Toggle)
     ------------------------------------------------------------------------ */
  function initTheme() {
    const root = document.documentElement;
    const btn = document.getElementById('theme-toggle');
    const saved = localStorage.getItem('cb-theme');

    if (saved === 'dark') {
      root.setAttribute('data-theme', 'dark');
      if (btn) btn.setAttribute('aria-pressed', 'true');
    }

    if (!btn) return;
    btn.addEventListener('click', () => {
      const isDark = root.getAttribute('data-theme') === 'dark';
      if (isDark) {
        root.removeAttribute('data-theme');
        localStorage.setItem('cb-theme', 'light');
        btn.setAttribute('aria-pressed', 'false');
      } else {
        root.setAttribute('data-theme', 'dark');
        localStorage.setItem('cb-theme', 'dark');
        btn.setAttribute('aria-pressed', 'true');
      }
    });
  }

  /* ------------------------------------------------------------------------
     2. Menu Mobile e Busca em Tempo Real
     ------------------------------------------------------------------------ */
  function initHeaderInteractions() {
    const menuBtn = document.getElementById('menu-toggle');
    const mobileMenu = document.getElementById('mobile-menu');
    const searchBtn = document.getElementById('search-toggle');
    const searchDrawer = document.getElementById('search-drawer');
    const searchInput = document.getElementById('search-input');
    const searchResults = document.getElementById('search-results');

    if (menuBtn && mobileMenu) {
      menuBtn.addEventListener('click', () => {
        const expanded = menuBtn.getAttribute('aria-expanded') === 'true';
        menuBtn.setAttribute('aria-expanded', String(!expanded));
        mobileMenu.hidden = expanded;
      });
    }

    if (searchBtn && searchDrawer && searchInput && searchResults) {
      searchBtn.addEventListener('click', () => {
        const expanded = searchBtn.getAttribute('aria-expanded') === 'true';
        searchBtn.setAttribute('aria-expanded', String(!expanded));
        searchDrawer.hidden = expanded;
        if (!expanded) {
          searchInput.focus();
        }
      });

      searchInput.addEventListener('input', () => {
        const query = normalizeText(searchInput.value.trim());
        if (!query) {
          searchResults.innerHTML = '';
          return;
        }

        const matches = VISIBLE_ARTICLES.filter((item) => {
          const haystack = normalizeText(
            `${item.title} ${item.summary} ${item.categoryLabel} ${item.author}`
          );
          return haystack.includes(query);
        }).slice(0, 6);

        if (matches.length === 0) {
          searchResults.innerHTML = '<p>Nenhum artigo encontrado para essa busca.</p>';
          return;
        }

        searchResults.innerHTML = matches
          .map(
            (item) => `
            <a class="search-result-item" href="${BASE_PREFIX}artigo.html?id=${item.id}">
              <span class="search-result-meta">${escapeHtml(item.categoryLabel)} · ${escapeHtml(item.date)}</span>
              <span class="search-result-title">${escapeHtml(item.title)}</span>
            </a>`
          )
          .join('');
      });
    }

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (searchDrawer && !searchDrawer.hidden && searchBtn) {
        searchDrawer.hidden = true;
        searchBtn.setAttribute('aria-expanded', 'false');
        searchBtn.focus();
      }
      if (mobileMenu && !mobileMenu.hidden && menuBtn) {
        mobileMenu.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     3. Validação e Envio da Newsletter (Netlify Forms + backup local)
     ------------------------------------------------------------------------ */
  function initNewsletter() {
    const NEWSLETTER_ENDPOINT = '/';
    const NEWSLETTER_TARGET_EMAIL = 'bwempreendimentosdigitais@gmail.com';
    const form = document.getElementById('newsletter-form');
    const emailInput = document.getElementById('newsletter-email');
    const feedback = document.getElementById('newsletter-feedback');

    // Ao clicar em "NEWSLETTER" no topo ou menu mobile, rola até o bloco e foca o campo
    document.querySelectorAll('a[href="#newsletter"]').forEach((trigger) => {
      trigger.addEventListener('click', (event) => {
        const target = document.getElementById('newsletter');
        if (!target) return;
        event.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (emailInput) {
          setTimeout(() => emailInput.focus({ preventScroll: true }), 250);
        }
      });
    });

    if (!form || !emailInput || !feedback) return;

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = emailInput.value.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      feedback.classList.remove('is-error', 'is-success');

      if (!email) {
        feedback.textContent = 'Digite um endereço de e-mail para continuar.';
        feedback.classList.add('is-error');
        emailInput.focus();
        return;
      }

      if (!emailRegex.test(email)) {
        feedback.textContent = 'E-mail inválido. Confira o formato (ex.: nome@dominio.com.br).';
        feedback.classList.add('is-error');
        emailInput.focus();
        return;
      }

      const payload = {
        'form-name': 'newsletter',
        email,
        origem: window.location.href,
        data: new Date().toISOString(),
        destino: NEWSLETTER_TARGET_EMAIL
      };

      try {
        const saved = JSON.parse(localStorage.getItem('cb-newsletter-subscribers') || '[]');
        const exists = saved.some((entry) =>
          (typeof entry === 'string' ? entry : entry.email) === email
        );
        if (!exists) {
          saved.push({ email, origem: payload.origem, data: payload.data });
          localStorage.setItem('cb-newsletter-subscribers', JSON.stringify(saved));
        }
      } catch {
        // Ignora falha de armazenamento em navegação privada restrita
      }

      if (window.location.protocol !== 'file:') {
        try {
          await fetch(NEWSLETTER_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(payload).toString()
          });
        } catch {
          // Mantém fluxo resiliente se offline ou em servidor estático local sem POST
        }
      }

      feedback.textContent = 'Inscrição realizada';
      feedback.classList.add('is-success');
      form.reset();
    });
  }

  /* ------------------------------------------------------------------------
     4. Diálogo Institucional (Sobre / Privacidade)
     ------------------------------------------------------------------------ */
  /* ------------------------------------------------------------------------
     4. Formulário de Contato (contato.html — Netlify Forms + validação)
     ------------------------------------------------------------------------ */
  function initContactForm() {
    const form = document.getElementById('contact-form');
    const feedback = document.getElementById('contact-feedback');
    if (!form || !feedback) return;

    const nameInput = document.getElementById('contact-name');
    const emailInput = document.getElementById('contact-email');
    const topicInput = document.getElementById('contact-topic');
    const msgInput = document.getElementById('contact-message');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const nome = (nameInput?.value || '').trim();
      const email = (emailInput?.value || '').trim();
      const assunto = (topicInput?.value || '').trim();
      const mensagem = (msgInput?.value || '').trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      feedback.classList.remove('is-error', 'is-success');

      if (!nome || !email || !mensagem) {
        feedback.textContent = 'Preencha nome, e-mail e mensagem para enviar.';
        feedback.classList.add('is-error');
        return;
      }

      if (!emailRegex.test(email)) {
        feedback.textContent = 'E-mail inválido. Confira o formato antes de enviar.';
        feedback.classList.add('is-error');
        emailInput?.focus();
        return;
      }

      if (window.location.protocol !== 'file:') {
        try {
          await fetch('/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              'form-name': 'contato',
              nome,
              email,
              assunto,
              mensagem,
              destino: 'bwempreendimentosdigitais@gmail.com'
            }).toString()
          });
        } catch {
          // Mantém fluxo resiliente em servidor estático local
        }
      }

      feedback.textContent = 'Mensagem enviada';
      feedback.classList.add('is-success');
      form.reset();
    });
  }

  function initInfoLinks() {
    const links = document.querySelectorAll('[data-info]');
    if (!links.length) return;

    const copy = {
      sobre: {
        title: 'Sobre o Cérebros Binários',
        body: 'O Cérebros Binários é um portal editorial brasileiro focado em Inteligência Artificial, ciência aplicada, segurança digital e cultura tecnológica — sem sensacionalismo.'
      },
      privacidade: {
        title: 'Política de Privacidade',
        body: 'Respeitamos sua privacidade: este portal não utiliza rastreadores invasivos de terceiros. Preferências visuais (como modo escuro) ficam salvas apenas no seu navegador.'
      }
    };

    links.forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const key = link.getAttribute('data-info');
        const info = copy[key];
        if (!info) return;

        let dialog = document.getElementById('cb-info-dialog');
        if (!dialog) {
          dialog = document.createElement('dialog');
          dialog.id = 'cb-info-dialog';
          dialog.style.maxWidth = '520px';
          dialog.style.border = '3px solid var(--border-strong)';
          dialog.style.background = 'var(--bg-primary)';
          dialog.style.color = 'var(--text-primary)';
          dialog.style.padding = '1.75rem';
          document.body.appendChild(dialog);
        }

        dialog.innerHTML = `
          <h2 style="margin-top:0;font-family:var(--font-display);">${escapeHtml(info.title)}</h2>
          <p style="line-height:1.6;color:var(--text-secondary);">${escapeHtml(info.body)}</p>
          <button type="button" class="btn btn-accent" id="cb-dialog-close">Fechar</button>
        `;
        dialog.showModal();
        dialog.querySelector('#cb-dialog-close').addEventListener('click', () => dialog.close());
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. Página Inicial (index.html)
     ------------------------------------------------------------------------ */
  function renderHomePage() {
    const heroContainer = document.getElementById('hero-container');
    const editorialGrid = document.getElementById('editorial-picks-grid');
    const mostReadList = document.getElementById('most-read-list');
    const categoryContainer = document.getElementById('category-sections-container');
    const entendaGrid = document.getElementById('entenda-grid');

    if (!heroContainer) return;

    // 5.1 Capa editorial 3 colunas (Wired-inspired): Curadoria + Manchete + Mais Lidas
    const hero = ARTICLES_BY_RECENCY.find((a) => a.featured) || ARTICLES_BY_RECENCY[0];
    const picks = ARTICLES_BY_RECENCY.filter((a) => a.editorialPick && a.id !== hero?.id).slice(0, 3);
    const mostRead = VISIBLE_ARTICLES
      .filter((a) => a.mostReadRank > 0)
      .sort((a, b) => a.mostReadRank - b.mostReadRank || Number(b.id) - Number(a.id))
      .slice(0, 5);

    if (hero) {
      const picksHtml = picks
        .map(
          (a, idx) => `
            <article class="hero-pick-item">
              ${
                idx === 0
                  ? `<a class="hero-pick-media" href="artigo.html?id=${a.id}" aria-label="${escapeHtml(a.title)}">
                      <img src="${escapeHtml(resolveAsset(a.image))}" alt="${escapeHtml(a.imageAlt)}" width="480" height="270">
                    </a>`
                  : ''
              }
              <span class="tag">${escapeHtml(a.categoryLabel)}</span>
              <h3 class="hero-pick-title">
                <a class="animated-link" href="artigo.html?id=${a.id}">${escapeHtml(a.title)}</a>
              </h3>
              <div class="card-meta">${escapeHtml(a.date)} · ${escapeHtml(a.readTime)}</div>
            </article>
          `
        )
        .join('');

      const mostReadHtml = mostRead
        .map(
          (a, idx) => `
            <li class="hero-most-read-item">
              <span class="most-read-num">0${idx + 1}</span>
              <div>
                <span class="tag">${escapeHtml(a.categoryLabel)}</span>
                <h3 class="most-read-title">
                  <a class="animated-link" href="artigo.html?id=${a.id}">${escapeHtml(a.title)}</a>
                </h3>
                <div class="card-meta">${escapeHtml(a.readTime)} · ${escapeHtml(a.author)}</div>
              </div>
            </li>
          `
        )
        .join('');

      heroContainer.innerHTML = `
        <div class="hero-editorial-grid">
          <aside class="hero-col-left" aria-label="Seleção Editorial">
            <div class="hero-col-header">
              <h2 class="hero-col-heading">Seleção Editorial</h2>
              <a class="hero-col-link animated-link" href="categoria.html?c=ia">Explorar</a>
            </div>
            <div class="hero-picks-stack">
              ${picksHtml}
            </div>
          </aside>

          <article class="hero-card hero-col-center">
            <div>
              <a class="hero-media" href="artigo.html?id=${hero.id}" aria-label="${escapeHtml(hero.title)}">
                <img src="${escapeHtml(hero.image)}" alt="${escapeHtml(hero.imageAlt)}" width="1200" height="675">
              </a>
              <p class="media-caption">${escapeHtml(hero.imageCaption)}</p>
            </div>
            <div>
              <div class="hero-kicker">
                <span class="tag">Manchete</span>
              </div>
              <h1 class="hero-title">
                <a class="animated-link" href="artigo.html?id=${hero.id}">${escapeHtml(hero.title)}</a>
              </h1>
              <p class="hero-deck">${escapeHtml(hero.summary)}</p>
              <div class="meta-line">
                <span>Por ${escapeHtml(hero.author)}</span>
                <span>·</span>
                <span>${escapeHtml(hero.date)}</span>
                <span>·</span>
                <span>${escapeHtml(hero.readTime)} de leitura</span>
              </div>
            </div>
          </article>

          <aside class="hero-col-right" aria-label="Mais Lidas e Em Alta">
            <div class="hero-col-header">
              <h2 class="hero-col-heading">Mais Lidas · Em Alta</h2>
            </div>
            <ol class="hero-most-read-list">
              ${mostReadHtml}
            </ol>
          </aside>
        </div>
      `;
    }

    // 5.2 Seleção editorial (caso exista grade dedicada)
    if (editorialGrid) {
      const morePicks = ARTICLES_BY_RECENCY.filter((a) => a.editorialPick && a.id !== hero?.id).slice(0, 4);
      editorialGrid.innerHTML = morePicks.map((a) => createArticleCard(a, { showExcerpt: false })).join('');
    }

    // 5.3 Mais lidas (caso exista lista dedicada)
    if (mostReadList) {
      mostReadList.innerHTML = mostRead
        .map(
          (a, idx) => `
          <li class="most-read-item">
            <span class="most-read-num">0${idx + 1}</span>
            <div>
              <span class="tag">${escapeHtml(a.categoryLabel)}</span>
              <h3 class="most-read-title">
                <a class="animated-link" href="artigo.html?id=${a.id}">${escapeHtml(a.title)}</a>
              </h3>
              <div class="card-meta">${escapeHtml(a.readTime)} · ${escapeHtml(a.author)}</div>
            </div>
          </li>`
        )
        .join('');
    }

    // 5.4 Seções por editoria (3 cartões por editoria)
    if (categoryContainer) {
      const orderedSlugs = ['ia', 'ciencia', 'gadgets', 'seguranca', 'cultura-digital', 'futuro'];
      categoryContainer.innerHTML = orderedSlugs
        .map((slug) => {
          const cat = CATEGORIES[slug];
          const items = ARTICLES_BY_RECENCY.filter((a) => a.category === slug).slice(0, 3);
          if (!cat || !items.length) return '';
          return `
            <section class="section" aria-labelledby="titulo-${slug}">
              <div class="container">
                <div class="section-header">
                  <h2 class="section-title" id="titulo-${slug}">${escapeHtml(cat.label)}</h2>
                  <a class="section-link animated-link" href="categoria.html?c=${slug}">Ver tudo</a>
                </div>
                <div class="grid-3">
                  ${items.map((a) => createArticleCard(a)).join('')}
                </div>
              </div>
            </section>
          `;
        })
        .join('');
    }

    // 5.5 Área Entenda
    if (entendaGrid) {
      const guides = VISIBLE_ARTICLES.filter((a) => a.isEntenda).slice(0, 3);
      entendaGrid.innerHTML = guides
        .map(
          (a) => `
          <article class="entenda-card">
            <span class="entenda-badge">Guia rápido</span>
            <h3 class="card-title">
              <a class="animated-link" href="artigo.html?id=${a.id}">${escapeHtml(a.title)}</a>
            </h3>
            <p class="card-excerpt">${escapeHtml(a.summary)}</p>
            <div class="card-meta">${escapeHtml(a.categoryLabel)} · ${escapeHtml(a.readTime)} de leitura</div>
          </article>`
        )
        .join('');
    }
  }

  /* ------------------------------------------------------------------------
     6. Página de Artigo (artigo.html)
     ------------------------------------------------------------------------ */
  function renderArticleSources(article) {
    const sources = Array.isArray(article.sources) ? article.sources : [];
    if (!sources.length) return '';

    const itemsHtml = sources
      .map((src) => {
        const langTag = src.lang === 'pt-BR' ? 'pt-BR' : 'referência internacional';
        const linkHtml = src.url
          ? ` (<a class="animated-link" href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">acessar publicação</a>)`
          : '';
        return `<li><strong>${escapeHtml(src.name)}</strong> (${langTag}) — ${escapeHtml(src.topic)}${linkHtml}</li>`;
      })
      .join('');

    return `
      <aside class="article-sources" aria-labelledby="titulo-fontes">
        <h2 class="article-sources-title" id="titulo-fontes">Fontes de Origem</h2>
        <p class="article-sources-lead">Conteúdo original produzido pelo portal <strong>Cérebros Binários (CB)</strong> a partir das seguintes referências técnicas e científicas:</p>
        <ul class="article-sources-list">${itemsHtml}</ul>
      </aside>
    `;
  }

  function renderArticlePage() {
    const container = document.getElementById('article-container');
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const idParam = Number(params.get('id')) || 1;
    const article = ARTICLES.find((a) => a.id === idParam);

    if (!article) {
      container.innerHTML = `
        <div class="article-header">
          <span class="tag">404</span>
          <h1 class="article-title">Artigo não encontrado</h1>
          <p class="article-deck">O conteúdo solicitado não existe ou foi movido.</p>
          <a class="btn btn-accent" href="index.html">Voltar para a capa</a>
        </div>
      `;
      return;
    }

    document.title = `${article.title} — Cérebros Binários`;
    if (article.noindex) {
      let robotsMeta = document.querySelector('meta[name="robots"]');
      if (!robotsMeta) { robotsMeta = document.createElement('meta'); robotsMeta.name = 'robots'; document.head.appendChild(robotsMeta); }
      robotsMeta.content = 'noindex, follow';
    }
    const noindexIds = new Set(ARTICLES.filter((a) => a.noindex).map((a) => String(a.id)));
    const articleContent = String(article.content || '').replace(/<a\b[^>]*href="artigo\.html\?id=(\d+)"[^>]*>([\s\S]*?)<\/a>/gi,
      (full, id, inner) => (noindexIds.has(id) ? inner : full));

    const shareUrl = encodeURIComponent(window.location.href);
    const shareTitle = encodeURIComponent(article.title);

    container.innerHTML = `
      <div class="article-layout">
        <div class="article-main">
          <header class="article-header">
            <a class="tag" href="categoria.html?c=${escapeHtml(article.category)}">${escapeHtml(article.categoryLabel)}</a>
            <h1 class="article-title">${escapeHtml(article.title)}</h1>
            <p class="article-deck">${escapeHtml(article.summary)}</p>
            <div class="meta-line">
              <span>Por ${escapeHtml(article.author)}</span>
              <span>·</span>
              <span>${escapeHtml(article.date)}</span>
              <span>·</span>
              <span>${escapeHtml(article.readTime)} de leitura</span>
            </div>
          </header>

          <figure class="article-cover">
            <img src="${escapeHtml(article.image)}" alt="${escapeHtml(article.imageAlt)}" width="1200" height="675">
            <figcaption class="media-caption">${escapeHtml(article.imageCaption)}</figcaption>
          </figure>

          <div class="article-body">
            ${articleContent}
          </div>

          ${renderArticleSources(article)}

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
          <div class="sidebar-panel sidebar-panel--accent" id="article-toc-panel" hidden>
            <h2 class="sidebar-heading">Neste artigo</h2>
            <ol class="article-toc-list" id="article-toc-list"></ol>
          </div>

          <div class="sidebar-panel" id="article-sidebar-related">
            <h2 class="sidebar-heading">Na editoria &amp; Guias Entenda</h2>
            <ul class="sidebar-related-list" id="sidebar-related-list"></ul>
          </div>

          <div class="ad-slot-editorial" aria-hidden="true"></div>
        </aside>
      </div>
    `;

    // Montar índice de seções a partir dos subtítulos H2
    const bodyEl = container.querySelector('.article-body');
    const tocPanel = document.getElementById('article-toc-panel');
    const tocList = document.getElementById('article-toc-list');
    if (bodyEl && tocPanel && tocList) {
      const headings = Array.from(bodyEl.querySelectorAll('h2'));
      if (headings.length >= 2) {
        tocList.innerHTML = headings
          .map((h, idx) => {
            if (!h.id) h.id = `secao-${idx + 1}`;
            return `
              <li>
                <a class="article-toc-link" href="#${escapeHtml(h.id)}">
                  <span class="article-toc-num">0${idx + 1}</span>
                  <span>${escapeHtml(h.textContent.trim())}</span>
                </a>
              </li>
            `;
          })
          .join('');
        tocPanel.hidden = false;
      }
    }

    // Apoio editorial lateral: mesma editoria + guias Entenda
    const sidebarRelatedList = document.getElementById('sidebar-related-list');
    if (sidebarRelatedList) {
      const sameCategoryLateral = ARTICLES_BY_RECENCY.filter(
        (a) => a.category === article.category && a.id !== article.id
      ).slice(0, 2);
      const entendaGuides = ARTICLES_BY_RECENCY.filter(
        (a) => a.isEntenda && a.id !== article.id && !sameCategoryLateral.some((s) => s.id === a.id)
      ).slice(0, 2);
      const lateralItems = [...sameCategoryLateral, ...entendaGuides].slice(0, 4);

      sidebarRelatedList.innerHTML = lateralItems
        .map(
          (item) => `
            <li class="sidebar-related-item">
              <span class="tag">${item.isEntenda ? 'Entenda' : escapeHtml(item.categoryLabel)}</span>
              <h3 class="sidebar-related-title">
                <a class="animated-link" href="artigo.html?id=${item.id}">${escapeHtml(item.title)}</a>
              </h3>
              <div class="card-meta">${escapeHtml(item.readTime)} · ${escapeHtml(item.date)}</div>
            </li>
          `
        )
        .join('');
    }

    // Botão copiar link
    const copyBtn = document.getElementById('copy-link-btn');
    const copyFeedback = document.getElementById('copy-feedback');
    if (copyBtn && copyFeedback) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          copyFeedback.textContent = 'Link copiado!';
        } catch {
          copyFeedback.textContent = 'Copie a URL na barra do navegador.';
        }
        setTimeout(() => {
          copyFeedback.textContent = '';
        }, 2500);
      });
    }

    // Leia também (3 artigos da mesma categoria, completando com outros se necessário)
    const relatedGrid = document.getElementById('related-articles-grid');
    const relatedLink = document.getElementById('related-category-link');
    if (relatedLink) {
      relatedLink.href = `categoria.html?c=${article.category}`;
      relatedLink.textContent = `Mais em ${article.categoryLabel}`;
    }

    if (relatedGrid) {
      const sameCategory = VISIBLE_ARTICLES.filter(
        (a) => a.category === article.category && a.id !== article.id
      );
      const others = VISIBLE_ARTICLES.filter(
        (a) => a.category !== article.category && a.id !== article.id
      );
      const related = [...sameCategory, ...others].slice(0, 3);
      relatedGrid.innerHTML = related.map((a) => createArticleCard(a)).join('');
    }

    initCopyLink();
    initReadingProgress();
  }

  function initCopyLink() {
    const copyBtn = document.getElementById('copy-link-btn');
    const copyFeedback = document.getElementById('copy-feedback');
    if (!copyBtn || !copyFeedback || copyBtn.dataset.bound === 'true') return;
    copyBtn.dataset.bound = 'true';

    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        copyFeedback.textContent = 'Link copiado!';
      } catch {
        copyFeedback.textContent = 'Copie a URL na barra do navegador.';
      }
      setTimeout(() => {
        copyFeedback.textContent = '';
      }, 2500);
    });
  }

  function initReadingProgress() {
    const bar = document.getElementById('reading-progress');
    if (!bar) return;

    function updateProgress() {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const percent = docHeight > 0 ? Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))) : 0;
      bar.style.width = `${percent}%`;
      bar.setAttribute('aria-valuenow', String(percent));
    }

    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    updateProgress();
  }

  /* ------------------------------------------------------------------------
     7. Página de Categoria (categoria.html)
     ------------------------------------------------------------------------ */
  function renderCategoryPage() {
    const hero = document.getElementById('category-hero');
    const grid = document.getElementById('category-articles-grid');
    const loadMoreBtn = document.getElementById('load-more-btn');

    if (!hero || !grid || !loadMoreBtn) return;

    const params = new URLSearchParams(window.location.search);
    const slug = (params.get('c') || 'ia').toLowerCase();
    const cat = CATEGORIES[slug] || CATEGORIES.ia;

    document.title = `${cat.label} — Cérebros Binários`;

    // Marca editoria ativa no menu
    document.querySelectorAll('.nav-link').forEach((link) => {
      if (link.getAttribute('href') === `categoria.html?c=${cat.slug}`) {
        link.setAttribute('aria-current', 'page');
      }
    });

    hero.innerHTML = `
      <span class="tag">Editoria</span>
      <h1 class="category-hero-title">${escapeHtml(cat.label)}</h1>
      <p class="category-hero-desc">${escapeHtml(cat.description)}</p>
    `;

    const filtered = cat.slug === 'entenda'
      ? ARTICLES_BY_RECENCY.filter((a) => a.isEntenda)
      : ARTICLES_BY_RECENCY.filter((a) => a.category === cat.slug);

    const PAGE_SIZE = 3;
    let visibleCount = PAGE_SIZE;

    function draw() {
      const slice = filtered.slice(0, visibleCount);
      grid.innerHTML = slice.length
        ? slice.map((a) => createArticleCard(a)).join('')
        : '<p>Nenhum artigo publicado nesta editoria ainda.</p>';

      loadMoreBtn.hidden = visibleCount >= filtered.length;
    }

    loadMoreBtn.addEventListener('click', () => {
      visibleCount += PAGE_SIZE;
      draw();
    });

    draw();
  }

  /* ------------------------------------------------------------------------
     Inicialização
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initHeaderInteractions();
    initNewsletter();
    initContactForm();
    initInfoLinks();
    renderHomePage();
    renderArticlePage();
    renderCategoryPage();
    initCopyLink();
    initReadingProgress();
  });
})();
