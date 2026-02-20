

# Fix: Make Widgets Work in WordPress via Iframe Embed

## The Problem

WordPress (especially with WooCommerce/Astra themes) aggressively strips or blocks external scripts. Even with WPCode, the script is not appearing in the page HTML. The `<div>` is there but the JavaScript never loads.

## The Solution: Add an Iframe Embed Option

Instead of fighting WordPress's script restrictions, we'll add an **iframe-based embed** that works everywhere -- WordPress, Wix, Squarespace, any site builder. WordPress allows iframes in Custom HTML blocks without any plugins.

### How It Works

The tenant just pastes a single line into any WordPress Custom HTML block:

```html
<iframe src="https://lppyxeoskelndowurxay.supabase.co/functions/v1/booking-api?action=widget&tenant_slug=demo-saas&widget=hero" style="width:100%;border:none;min-height:400px;" loading="lazy"></iframe>
```

No plugins. No WPCode. No script tags. Just one line.

### What We Build

**1. New `widget` action in the booking-api edge function**

A new handler (`handleWidget`) that returns a **full standalone HTML page** for each widget type (hero, vehicles, booking). This page:
- Is self-contained (all CSS and JS inline)
- Fetches tenant settings and applies branding
- Auto-resizes via `postMessage` to the parent page so there's no scrollbar
- Links open in `_parent` so booking flows navigate the main page

**2. Auto-resize script**

A small script inside the iframe that sends its height to the parent via `postMessage`. A companion snippet in the iframe's `onload` listens for these messages and resizes the iframe dynamically. We'll include this in the embed code example.

**3. Update API Docs page**

Add a new "WordPress / Site Builder" section in the API docs with the simple iframe embed code for each widget type.

## Technical Details

### Files to Modify

1. **`supabase/functions/booking-api/index.ts`**
   - Add new action `widget` to the router
   - Create `handleWidget(supabase, tenantId, params)` function
   - Accepts query params: `widget` (hero/vehicles/booking), `tenant_slug`
   - Returns a complete HTML document with inline styles and scripts
   - Reuses existing render logic from `handleGetVehiclesWidget` / `handleGetBookingWidget` but wraps in a full HTML page
   - Includes a `postMessage` height reporter for auto-resize

2. **`src/pages/public/ApiDocs.tsx`**
   - Add a "WordPress / Easy Embed" section at the top of the docs
   - Show simple iframe code snippets for each widget
   - Include the auto-resize helper script

### Iframe HTML Structure (returned by the edge function)

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>/* all widget CSS inline */</style>
</head>
<body style="margin:0;padding:0;">
  <!-- widget content rendered here -->
  <script>
    // Auto-resize: tell parent our height
    function reportHeight() {
      window.parent.postMessage({type:'sf-resize', height: document.body.scrollHeight}, '*');
    }
    new ResizeObserver(reportHeight).observe(document.body);
    reportHeight();
  </script>
</body>
</html>
```

### Embed Code (what the tenant pastes in WordPress)

```html
<iframe 
  id="sf-widget" 
  src="https://[project-url]/functions/v1/booking-api?action=widget&tenant_slug=demo-saas&widget=hero" 
  style="width:100%;border:none;min-height:500px;" 
  loading="lazy">
</iframe>
<script>
window.addEventListener('message', function(e) {
  if (e.data && e.data.type === 'sf-resize') {
    document.getElementById('sf-widget').style.height = e.data.height + 'px';
  }
});
</script>
```

For WordPress users who can't use scripts at all, the iframe alone still works -- it just won't auto-resize (the `min-height` handles most cases).

### Simplest WordPress-only version (no auto-resize, no script needed)

```html
<iframe src="https://[url]/functions/v1/booking-api?action=widget&tenant_slug=demo-saas&widget=hero" style="width:100%;border:none;height:600px;" loading="lazy"></iframe>
```

This single line works in any WordPress Custom HTML block with zero plugins.

