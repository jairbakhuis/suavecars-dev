


# Fix: Make Widgets Work in WordPress via JS Loader + POST

## The Problem

Supabase Edge Functions **do not support serving HTML via GET requests** — the gateway rewrites `Content-Type: text/html` to `text/plain` for all GET responses. This means `<iframe src="...?action=widget">` will never render HTML.

## The Solution: JS Loader with POST-based Widget Fetching

The loader script (`action=loader`) now fetches widget HTML via **POST** (which preserves `text/html` Content-Type) and injects it into an iframe using `srcdoc`. This works everywhere — WordPress, Wix, Squarespace, any site builder.

### How It Works

The tenant adds this to their WordPress page (Custom HTML block, shortcode, or functions.php):

```html
<div data-sf-tenant="demo-saas" data-sf-widget="vehicles"></div>
<script src="https://[project-url]/functions/v1/booking-api?action=loader"></script>
```

The loader script:
1. Finds all `[data-sf-tenant]` divs on the page
2. Fetches widget HTML via POST to the booking-api
3. Creates an iframe with `srcdoc` containing the HTML
4. Auto-resizes via `postMessage`

### Key Technical Detail

- **GET requests** to Supabase Edge Functions cannot return `text/html` (platform restriction)
- **POST requests** can return `text/html` — the `htmlResponse` helper works correctly for POST
- The loader uses `application/javascript` Content-Type (supported for GET) and internally uses POST to fetch HTML
- Widget HTML is injected via `iframe.srcdoc` which renders correctly regardless of the source URL's Content-Type

### Available Widget Types

- `hero` — Date/location search form
- `vehicles` — Vehicle grid with pricing
- `booking` — CTA button linking to booking flow

### Files Modified

1. **`supabase/functions/booking-api/index.ts`** — Loader now uses POST + srcdoc instead of GET iframe src
