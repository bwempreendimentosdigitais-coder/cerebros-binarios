# Cérebros Binários

Portal editorial em português do Brasil sobre Inteligência Artificial, Ciência, Gadgets, Segurança, Cultura Digital e Futuro, construído em HTML, CSS e JavaScript puros com build estático de SEO.

## Estrutura do Projeto

```text
.
├── data/
│   └── site-data.json          # Fonte única de verdade (site, editorias e artigos)
├── assets/
│   └── img/                    # Capas padronizadas em minúsculas (.jpg)
├── scripts/
│   └── build-static-seo.js     # Gera articles.js, SEO/OG, páginas estáticas, sitemap.xml e robots.txt
├── artigos/                    # Páginas estáticas SEO por slug (geradas pelo build)
├── editorias/                  # Páginas estáticas SEO por editoria (geradas pelo build)
├── index.html                  # Capa do portal
├── artigo.html                 # Leitura dinâmica (?id=...)
├── categoria.html              # Listagem dinâmica por editoria (?c=...)
├── admin.html                  # Painel editorial local (cb-custom-articles)
├── articles.js                 # Dados sincronizados a partir de data/site-data.json
├── script.js                   # Busca em tempo real, tema escuro, newsletter e renderização
├── style.css                   # Identidade visual e modo escuro
├── netlify.toml                # Configuração de build, headers e redirects no Netlify
├── sitemap.xml                 # Mapa do site gerado automaticamente
└── robots.txt                  # Regras de indexação
```

## Fluxo Editorial e Publicação Automática

1. **Novo artigo rápido:** salve o JSON do artigo em `data/novo-artigo.json` (ou edite diretamente `data/site-data.json`).
2. **Imagem de capa:** salve a foto em `assets/img/<slug-do-artigo>.jpg` (minúsculas, extensão `.jpg`).
3. **Sincronia + Build + SEO local:**
   ```bash
   node scripts/build-static-seo.js
   python -m http.server 8080
   ```
   O script importa `data/novo-artigo.json` para `data/site-data.json` sem duplicar `id`/`slug`, limpa o arquivo de entrada, sincroniza `articles.js` e atualiza as páginas estáticas e `sitemap.xml`. Confira em `http://localhost:8080/index.html`.
4. **Publicação automática (GitHub → Netlify):**
   ```bash
   node scripts/build-static-seo.js && git add . && git commit -m "chore: atualiza build estatico e seo" && git push origin main
   ```

## Subir para o GitHub (`cerebros-binarios`)

```bash
git init
git branch -M main
git add .
git commit -m "chore: inicializa portal Cerebros Binarios"
git remote add origin https://github.com/SEU-USUARIO/cerebros-binarios.git
git push -u origin main
```

## Ativar Hospedagem Gratuita no Netlify (`cerebrosbinarios.netlify.app`)

1. Acesse o painel do **Netlify** e clique em **Add new site → Import an existing project**.
2. Conecte sua conta do **GitHub** e selecione o repositório **`cerebros-binarios`**.
3. Confirme as configurações detectadas pelo `netlify.toml`:
   - **Branch to deploy:** `main`
   - **Build command:** `node scripts/build-static-seo.js`
   - **Publish directory:** `.`
4. Clique em **Deploy site**.
5. Em **Site configuration → General → Site details → Change site name**, defina o nome como **`cerebrosbinarios`** para ativar a URL **`https://cerebrosbinarios.netlify.app`**.
