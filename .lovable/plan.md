

# Widget Styling Options for External Website Tenants

## Overview

When tenants choose "External Website (API)" mode, they currently only get a link to API docs. We'll add a **Widget Customization** panel in their settings so they can control how the embedded widgets look on their site -- colors, border radius, font, and whether to show/hide certain UI elements.

## What Changes

### 1. New Settings Fields (stored in `business_settings`)

Add the following configurable options that tenants can set from the Website Settings tab:

| Setting Key | Purpose | Default |
|---|---|---|
| `widget_primary_color` | Main button/accent color | Tenant's `primary_color` |
| `widget_secondary_color` | Secondary/background tint | `#f8fafc` |
| `widget_text_color` | Text color | `#1e293b` |
| `widget_border_radius` | Corner rounding (px) | `12` |
| `widget_font_family` | Font stack choice | System default |
| `widget_show_logo` | Show tenant logo in widgets | `true` |
| `widget_button_style` | Rounded vs square buttons | `rounded` |

No database migration needed -- these are just key/value pairs in the existing `business_settings` table.

### 2. Settings UI: Widget Appearance Card

In `WebsiteSettingsTab.tsx`, when `websiteMode === "external"`, show a new **Widget Appearance** card below the API docs link with:

- **Primary Color** -- color input with hex code text field (for buttons, active states, links)
- **Secondary Color** -- color input (for backgrounds, hover states)
- **Text Color** -- color input (for body text)
- **Border Radius** -- slider (0-24px) with live preview
- **Font** -- dropdown: System Default, Inter, Roboto, Open Sans, Poppins
- **Show Logo** -- toggle switch
- **Button Style** -- radio: Rounded / Square / Pill
- **Live Preview** -- a mini mock widget card showing how the styling looks in real-time

### 3. Embed Script Updates

In `booking-api/index.ts`, update the `get_settings` response to include all `widget_*` settings. Then in the embed script (`handleGetEmbedScript`):

- Each widget function (`renderHero`, `renderVehicles`, `renderBookingWidget`) already fetches settings via `get_settings`
- Extract `widget_*` values and apply them as CSS custom properties on the widget container
- Fall back to tenant `primary_color` if `widget_primary_color` is not set
- Support `data-*` attribute overrides on the embed div for per-instance customization (e.g., `data-primary-color="#FF5733"` overrides the saved setting)

### 4. Data Attribute Overrides (Advanced)

Allow tenants to override saved styles per widget instance via HTML attributes:

```html
<div data-suavefleet 
     data-tenant="my-slug" 
     data-widget="hero"
     data-primary-color="#E63946"
     data-border-radius="8"
     data-font="Poppins">
</div>
```

This gives advanced users fine-grained control without touching settings.

### 5. API Docs Update

Update `ApiDocs.tsx` to document:
- The new styling attributes available on embed divs
- That saved styling from settings is applied automatically
- That `data-*` attributes override saved settings

## Technical Details

### Files to Modify

1. **`src/components/settings/WebsiteSettingsTab.tsx`**
   - Add a "Widget Appearance" Card inside the `websiteMode === "external"` block
   - Color inputs (`<input type="color">` paired with text hex input)
   - Slider for border radius
   - Select for font family
   - Switch for logo visibility
   - RadioGroup for button style
   - Live preview mock component
   - Each input calls `handleUpdateSetting("widget_primary_color", value)` on change

2. **`src/i18n/locales/en.json`** and **`src/i18n/locales/nl.json`**
   - Add translation keys for all new labels

3. **`supabase/functions/booking-api/index.ts`**
   - In `handleGetSettings`: include `widget_*` settings in the response
   - In embed script: read widget style settings from the fetched settings object, merge with any `data-*` attribute overrides, and apply as CSS variables (`--sf-primary`, `--sf-radius`, etc.) to each widget container
   - Update all hardcoded color references in the widget CSS to use these variables

4. **`src/pages/public/ApiDocs.tsx`**
   - Add a "Widget Styling" section documenting `data-*` override attributes

### Settings Flow

```text
Tenant saves colors in Settings
         |
         v
Stored in business_settings table
         |
         v
get_settings API returns widget_* values
         |
         v
Embed script reads them + merges data-* overrides
         |
         v
CSS variables applied to widget container
         |
         v
All buttons, cards, text inherit the styles
```

### No Migration Required

All styling options use the existing `business_settings` key-value table. No schema changes needed.

