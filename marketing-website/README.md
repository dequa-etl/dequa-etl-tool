# Dequa ETL — Marketing Website

Business advertising website for **Dequa ETL** — AI-Powered Data Pipeline Testing & Observability Platform.

## Pages

| Page | File | Purpose |
|------|------|---------|
| Homepage | `index.html` | Landing page with hero, features, testimonials, CTA |
| Features | `features.html` | Full platform capabilities, integrations, SDK/CLI |
| Pricing | `pricing.html` | 3-tier pricing with interactive calculator |
| Compare | `comparison.html` | vs Monte Carlo, Great Expectations, Soda |
| About | `about.html` | Company mission, values, team, stats |
| Demo | `demo.html` | 5-step product tour with dashboard mockup |
| Contact | `contact.html` | Contact form, info cards, response times |
| Blog | `blog.html` | 5 articles, newsletter signup |

## Tech Stack

- **Pure HTML5** — No frameworks, no build step
- **Shared CSS** — `css/styles.css` (responsive, dark theme, glassmorphism)
- **Vanilla JS** — `js/main.js` (scroll animations, pricing calculator, counters)
- **Google Fonts** — Inter + Outfit

## Quick Start

### Local Development

```bash
# Option 1: Docker (Port 9090)
cd marketing-website
docker compose up -d

# Or build & run Docker container directly:
docker build -t dequa-marketing-website .
docker run -d -p 9090:80 --name dequa-marketing-website dequa-marketing-website

# Option 2: Python
cd marketing-website
python -m http.server 8080

# Option 3: Node.js
npx serve .

# Option 4: PHP
php -S localhost:8080
```

Open `http://localhost:9090` (Docker) or `http://localhost:8080` in your browser.


### Deployment

**Static Hosting** (any provider works):
- **Netlify**: Drag & drop the `marketing-website/` folder
- **Vercel**: `vercel --prod` from this directory
- **GitHub Pages**: Push to `gh-pages` branch
- **Cloudflare Pages**: Connect repo, set build output to `marketing-website/`
- **AWS S3**: Upload files, enable static website hosting
- **Nginx**: Copy files to `/var/www/dequa-etl.io/`

### Nginx Config

```nginx
server {
    listen 80;
    server_name dequa-etl.io www.dequa-etl.io;
    root /var/www/marketing-website;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }

    location /status {
        proxy_pass http://localhost:8000;
    }

    location / {
        proxy_pass http://localhost:3000;
    }
}
```

## Customization

### Update Pricing
Edit `pricing.html` and update the values in the JavaScript calculator section.

### Update Testimonials
Edit the testimonials section in `index.html`.

### Update Blog Articles
Edit `blog.html` to add/modify articles. For a real blog, integrate with a CMS or static blog generator.

### Add Images
Place images in the `images/` directory and update `src` attributes.

## SEO Checklist

- [x] Meta descriptions on all pages
- [x] Semantic HTML5 structure
- [x] Responsive design (mobile-first)
- [x] Fast load times (no framework overhead)
- [ ] Add Open Graph meta tags
- [ ] Add Twitter Card meta tags
- [ ] Add sitemap.xml
- [ ] Add robots.txt
- [ ] Set up Google Analytics
- [ ] Submit to Google Search Console

## File Structure

```
marketing-website/
├── index.html          # Landing page
├── features.html       # Features overview
├── pricing.html        # Pricing & calculator
├── comparison.html     # Competitor comparison
├── about.html          # Company info
├── demo.html           # Product tour
├── contact.html        # Contact form
├── blog.html           # Blog articles
├── css/
│   └── styles.css      # Global styles
├── js/
│   └── main.js         # Global scripts
├── images/             # Image assets
└── README.md           # This file
```
