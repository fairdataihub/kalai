# Kalai

**Kalai** is a dynamic thumbnail generation service that creates branded social media preview (Open Graph) images for FAIR Data Innovations Hub projects and beyond. It is built with [Next.js](https://nextjs.org/) and [`@vercel/og`](https://vercel.com/docs/functions/og-image-generation), and gives you a single API endpoint that returns a consistent, professional-looking 1200×630 thumbnail for any page.

## Why Kalai Exists

Kalai was created to solve the problem of inconsistent social media previews across FAIR Data Innovations Hub projects. Instead of manually creating thumbnails for each piece of content, Kalai provides:

- One design system for every thumbnail
- On-demand thumbnails with custom titles and descriptions
- Built-in branding for FAIR Data Innovations Hub projects
- A simple API endpoint that can be used anywhere
- Automatic text fitting, so long titles (such as poster titles) still fit
- Optional caching of rendered images on Bunny Storage and CDN

## Quick Start

### Prerequisites

- Node.js 24 and pnpm 12 (both pinned in [`mise.toml`](mise.toml); run `mise install` if you use [mise](https://mise.jdx.dev/))

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/fairdataihub/kalai.git
   cd kalai
   ```

2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Start the development server:

   ```bash
   pnpm dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) to see the thumbnail generator interface.

No environment variables are needed for local development. Without them, images are rendered on every request and the cache, metrics and admin page are off.

## How to Use

### Web Interface

Visit the application and fill out the form with:

- **Title**: The main heading for your thumbnail
- **Description**: Supporting text (optional)
- **Application**: Choose from predefined projects or enter a custom name
- **Organization**: Select the organization branding

Submit the form to render a preview, along with how long it took and whether it came from the cache. You can download the image or copy its URL to use in your own project. The form also has title and description presets of different lengths for testing how the text fits.

### API Usage

Generate thumbnails programmatically using the API endpoint:

```http
GET /api/generate?title=Your%20Title&description=Your%20Description&app=your-app&org=your-org
```

**Parameters:**

- `title` (required): The main title text. Cut at 160 characters.
- `description` (optional): Supporting description text. Cut at 320 characters.
- `app` (required): Application identifier (see supported apps below). Any other value is shown as-is on the hub's artwork.
- `org` (optional): Organization identifier (defaults to `fairdataihub`)

Font sizes for the title and description shrink together to fit the text column, so you do not need to shorten text yourself.

**Example:**

```text
https://kalai.fairdataihub.org/api/generate?title=FAIR%20Data%20Innovations%20Hub&description=Making%20FAIR%20data%20practices%20more%20accessible&app=fairdataihub&org=fairdataihub
```

When caching is on, a request for an image that was already rendered returns a `302` redirect to the cached copy on the CDN. Clients that follow redirects (browsers and social media crawlers do) see no difference.

### For AI Agents

[`/llms.txt`](https://kalai.fairdataihub.org/llms.txt) describes the API in plain text for AI coding agents: the parameters, every supported app and organization, and example meta tags. It is built from the same app and organization lists as the image route, so it stays current.

### Supported Applications

- **fairdataihub**: [FAIR Data Innovations Hub](https://fairdataihub.org/)
- **soda-for-sparc**: [SODA for SPARC](https://docs.sodaforsparc.io/)
- **fairshare**: [FAIRshare](https://docs.fairshareapp.io/)
- **ai-readi**: [AI-READI](https://aireadi.org/)
- **ai-readi-docs**: [AI-READI Documentation](https://docs.aireadi.org/)
- **fair-biors**: [FAIR-BioRS](https://fair-biors.org/)
- **fairhub**: [Fairhub](https://fairhub.io/)
- **fairhub-docs**: [Fairhub Documentation](https://docs.fairhub.io/)
- **eyeact**: [Eye ACT](https://eyeactstudy.org/)
- **envision-portal**: Envision Portal
- **codefair**: [codefair](https://codefair.io/)
- **dmp-chef**: DMP Chef
- **posters-science**: Posters.science
- **scholar-data**: [Scholar Data](https://scholardata.io/)
- **scholar-data-docs**: [Scholar Data Documentation](https://docs.scholardata.io/)
- **custom**: Any custom application name

### Supported Organizations

- **fairdataihub**: FAIR Data Innovations Hub
- **ai-readi**: AI-READI
- **eyeact**: Eye ACT
- **fair-biors**: FAIR Biomedical Research Software
- **scholar-data**: Scholar Data
- **fairdataihub-cdl**: FAIR Data Innovations Hub & California Digital Library

## Caching, Metrics and Admin

In production, Kalai can cache every rendered image so each unique set of parameters is rendered only once. This needs a [Bunny](https://bunny.net/) storage zone with a pull zone in front of it, and a Bunny Database (libSQL).

How it works:

- Each request is hashed (title, description, app and org) into a cache key.
- On a miss, the image is rendered, uploaded to Bunny Storage under `og/`, and recorded in the `og_images` table with a 30-day expiry.
- On a hit, the API redirects to the CDN copy.
- Deploys keep the cache. After a visual change that should replace existing images, bump `CACHE_KEY_VERSION` in `lib/ogCache.ts` or purge the cache from the admin page.
- Requests to `localhost` are never cached or tracked.

Each cached request is also logged in the `og_events` table (hit, miss or error, plus timings and size). The tables are created automatically on first use.

### Environment Variables

Add these to `.env` locally, or to your hosting provider's settings:

| Variable                           | Purpose                                                         |
| ---------------------------------- | --------------------------------------------------------------- |
| `BUNNY_DATABASE_URL`               | libSQL URL of the Bunny Database                                |
| `BUNNY_DATABASE_FULL_ACCESS_TOKEN` | Access token for the database                                   |
| `BUNNY_STORAGE_ENDPOINT`           | Storage zone URL, such as `https://storage.bunnycdn.com/<zone>` |
| `BUNNY_STORAGE_KEY`                | Storage zone password (API key)                                 |
| `BUNNY_CDN_URL`                    | Pull zone URL that serves the storage zone                      |
| `ADMIN_PASSWORD`                   | Turns on the admin page (optional)                              |

The cache is used only when `NODE_ENV` is `production` and all five Bunny variables are set.

### Admin Page

Set `ADMIN_PASSWORD` and visit `/admin` to:

- See request counts, hit rate, render times and errors for the last 24 hours, 7 days and 30 days, and the most requested apps
- Browse every cached image, sorted by request count or date, with its parameters, request count, expiry and the commit it was rendered with
- Delete single images or the whole cache

### Cleaning Up Storage

```bash
pnpm purge-orphans
```

This deletes files under `og/` that have no database row or whose row has expired, removes the expired rows, and prunes metric events older than 90 days. It reads the Bunny variables from `.env`. Options:

- `--grace-minutes=<n>`: skip files changed in the last `n` minutes (default 10), since uploads happen just before their row is written
- `--metrics-days=<n>`: how many days of metrics to keep (default 90)

## Reusing This Project

### For Your Own Organization

1. **Fork the Repository**: Start by forking this repository to your own GitHub account.
2. **Update Branding**: Replace the background images in the `public/` directory with your own. We use [bgJar](https://bgjar.com/) to create ours.
3. **Customize Applications**: Edit the `APPS` list in [`pages/index.tsx`](pages/index.tsx) and the `APPS` map in [`lib/brands.ts`](lib/brands.ts).
4. **Update Organizations**: Edit the `ORGS` list in [`pages/index.tsx`](pages/index.tsx) and the `ORGS` map in [`lib/brands.ts`](lib/brands.ts).
5. **Deploy**: Deploy to Vercel or your preferred platform.

## Customization Guide

### 1. Add New Applications

- In [`lib/brands.ts`](lib/brands.ts), add an entry to `APPS` with a `label` (shown in the footer; leave empty to hide it), a `background` file from `public/`, and an `accent` color.
- In [`pages/index.tsx`](pages/index.tsx), add the same key to the `APPS` list so it shows up in the form. [`/llms.txt`](app/llms.txt/route.ts) picks up the new app on its own.

### 2. Add New Organizations

- In [`lib/brands.ts`](lib/brands.ts), add an entry to `ORGS` with the `name`, whether to show the GitHub and Twitter icons, and the `social` handle.
- In [`pages/index.tsx`](pages/index.tsx), add it to the `ORGS` list.

### 3. Change Background Images

Replace or add SVG files in [`public/`](public/). File names must end in `Background.svg` to be bundled with the API route (see `outputFileTracingIncludes` in [`next.config.js`](next.config.js)).

### 4. Modify the Thumbnail Layout

The layout is the JSX in `renderImage` in [`app/api/generate/route.tsx`](app/api/generate/route.tsx). Image dimensions and fonts are set in the `ImageResponse` options at the end of that function.

### 5. Adjust Text Fitting

[`lib/textLayout.ts`](lib/textLayout.ts) picks the title and description font sizes and line counts. It holds the character limits (`TITLE_MAX`, `DESCRIPTION_MAX`), the column size, and the font size ranges. If you change fonts, update the average character widths there too.

### 6. Custom Fonts

Add `.woff` or `.otf` files to [`assets/`](assets/), load them in `renderImage`, and register them in the `fonts` option of `ImageResponse`. The current design uses Fraunces for headings and Plus Jakarta Sans for body text.

### 7. Web Interface Styling

The form is styled with Tailwind CSS. See [`styles/globals.css`](styles/globals.css) and [`tailwind.config.js`](tailwind.config.js).

## Deployment

### Vercel (Recommended)

1. Connect your GitHub repository to Vercel
2. Deploy automatically on push to `main`
3. Add the environment variables above if you want caching and the admin page
4. Update the domain references in the code if using a custom domain

The commit SHA recorded with each cached image comes from `VERCEL_GIT_COMMIT_SHA` on Vercel, or from `git rev-parse HEAD` elsewhere.

### Other Platforms

The application can be deployed to any platform that supports Next.js, such as Netlify, Railway, DigitalOcean App Platform or AWS Amplify. Without the Bunny cache, the API sends a 30-day `Cache-Control` header, so put a CDN in front of it to avoid re-rendering images.

## Development

### Available Scripts

```bash
pnpm dev            # Start development server
pnpm build          # Build for production
pnpm start          # Start production server
pnpm lint           # Run oxlint
pnpm purge-orphans  # Clean up expired and orphaned cached images
```

### Project Structure

```bash
kalai/
├── app/
│   ├── admin/                # Cache admin page and its server actions
│   ├── api/generate/route.tsx # Thumbnail generation endpoint
│   └── llms.txt/route.ts     # API guide for AI coding agents
├── assets/                   # Font files
├── lib/
│   ├── adminAuth.ts          # Admin password and session cookie
│   ├── brands.ts             # Apps and organizations (APPS, ORGS)
│   ├── ogAdmin.ts            # Listing and deleting cached images
│   ├── ogCache.ts            # Bunny Storage and database cache
│   ├── ogMetrics.ts          # Request metrics
│   └── textLayout.ts         # Title and description fitting
├── pages/
│   ├── _app.tsx
│   └── index.tsx             # Thumbnail generator form
├── public/                   # Background images
├── scripts/
│   └── purge-orphans.ts      # Storage cleanup script
├── styles/
│   └── globals.css
└── mise.toml                 # Node and pnpm versions
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
