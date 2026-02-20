

## Website Mode & API Integration Settings

### What This Does
Adds a new "Website Mode" section at the top of the Website settings tab, letting tenants choose between:
1. **Built-in Website** (default) -- use the platform's hosted website as today
2. **External Website (API)** -- tenant has their own website and uses our Booking API

When "External Website" is selected:
- A field appears to enter their website URL (e.g., `https://www.mycarrental.com`)
- A link to the API documentation page is shown so they can set up integration
- The "View Website" link in the sidebar navigation points to their external URL instead of the built-in site
- The remaining website customization cards (hero, fleet section, etc.) are hidden since they don't apply

### Changes

**1. WebsiteSettingsTab.tsx** -- Add Website Mode card at the top
- Add a new card "Website Mode" with two radio-style options (built-in vs external)
- When "external" is chosen, show:
  - An input field for the external website URL (`external_website_url` business setting)
  - An info box with a link to `/api-docs` explaining how to connect
- When "built-in" is chosen (or not set), show all existing website customization cards as normal
- Uses two new business settings: `website_mode` ("built-in" or "external") and `external_website_url`

**2. AppLayout.tsx** -- Update "View Website" nav link
- Read the `website_mode` and `external_website_url` business settings
- When mode is "external" and a URL is provided, use that URL for the "View Website" nav item instead of `publicPath`

**3. Translation files** (en.json, nl.json)
- Add translation keys for the new UI labels

### Technical Details

- Two new business settings stored in the `business_settings` table (no schema changes needed):
  - `website_mode`: `"built-in"` or `"external"` (is_public: true)
  - `external_website_url`: the tenant's website URL (is_public: true)
- The WebsiteSettingsTab will conditionally render the website customization cards only when mode is "built-in"
- The AppLayout reads these settings (already fetches `useBusinessSettings()`) and overrides the nav link href when appropriate
