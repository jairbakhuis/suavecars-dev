import { useState } from "react";
import { Copy, Check, ChevronDown, ChevronRight, ExternalLink, Code2, Globe, Zap, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const API_BASE_URL = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID || "your-project"}.supabase.co/functions/v1/booking-api`;

const endpoints = [
  {
    action: "get_vehicles",
    title: "List Vehicles",
    description: "List available car models for a tenant, optionally filtered by pickup/return dates.",
    params: [
      { name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" },
      { name: "pickup_date", type: "string", required: false, desc: "ISO date — filters to available vehicles only" },
      { name: "return_date", type: "string", required: false, desc: "ISO date — used with pickup_date" },
      { name: "category", type: "string", required: false, desc: "Filter by vehicle category" },
    ],
    exampleRequest: {
      action: "get_vehicles",
      tenant_slug: "my-rental-company",
      pickup_date: "2026-03-01",
      return_date: "2026-03-05",
    },
    exampleResponse: {
      success: true,
      vehicles: [
        { id: "uuid", brand: "Toyota", model: "Corolla", daily_rate: 75, seats: 5, transmission: "automatic", fuel_type: "petrol", available_count: 3 },
      ],
      total: 1,
    },
  },
  {
    action: "get_vehicle",
    title: "Get Vehicle Details",
    description: "Get details for a specific vehicle or car model.",
    params: [
      { name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" },
      { name: "car_model_id", type: "string", required: false, desc: "Car model UUID" },
      { name: "vehicle_id", type: "string", required: false, desc: "Specific vehicle UUID" },
    ],
    exampleRequest: { action: "get_vehicle", tenant_slug: "my-rental-company", car_model_id: "uuid" },
    exampleResponse: { success: true, car_model: { id: "uuid", brand: "Toyota", model: "Corolla", daily_rate: 75 }, vehicles: [{ id: "uuid", license_plate: "AB-123", color: "White", status: "available" }] },
  },
  {
    action: "check_availability",
    title: "Check Availability",
    description: "Check if a vehicle or car model is available for the given dates.",
    params: [
      { name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" },
      { name: "vehicle_id", type: "string", required: false, desc: "Specific vehicle UUID" },
      { name: "car_model_id", type: "string", required: false, desc: "Or check by car model" },
      { name: "pickup_date", type: "string", required: true, desc: "ISO date" },
      { name: "return_date", type: "string", required: true, desc: "ISO date" },
    ],
    exampleRequest: { action: "check_availability", tenant_slug: "my-rental-company", car_model_id: "uuid", pickup_date: "2026-03-01", return_date: "2026-03-05" },
    exampleResponse: { success: true, available: true, available_count: 3, car_model_id: "uuid" },
  },
  {
    action: "get_extras",
    title: "List Extras",
    description: "List all available rental extras (child seat, GPS, etc.).",
    params: [{ name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" }],
    exampleRequest: { action: "get_extras", tenant_slug: "my-rental-company" },
    exampleResponse: { success: true, extras: [{ id: "uuid", name: "Child Seat", daily_rate: 10, flat_fee: 0, category: "Safety" }] },
  },
  {
    action: "get_locations",
    title: "List Locations",
    description: "List all pickup/return locations with fees.",
    params: [{ name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" }],
    exampleRequest: { action: "get_locations", tenant_slug: "my-rental-company" },
    exampleResponse: { success: true, locations: [{ id: "uuid", name: "Airport", address: "123 Airport Rd", pickup_fee: 25, dropoff_fee: 25 }] },
  },
  {
    action: "get_settings",
    title: "Get Settings",
    description: "Get public business settings (currency, tax rate, etc.) and active seasons.",
    params: [{ name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" }],
    exampleRequest: { action: "get_settings", tenant_slug: "my-rental-company" },
    exampleResponse: { success: true, settings: { currency: "EUR", tax_rate: "21", business_name: "My Rental Co" }, seasons: [] },
  },
  {
    action: "create_booking",
    title: "Create Booking",
    description: "Create a full reservation including client record, contract, and invoice. Pricing is calculated server-side.",
    params: [
      { name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" },
      { name: "vehicle_id", type: "string", required: false, desc: "Specific vehicle UUID (or use car_model_id)" },
      { name: "car_model_id", type: "string", required: false, desc: "Auto-assigns an available vehicle from this model" },
      { name: "pickup_date", type: "string", required: true, desc: "ISO datetime" },
      { name: "return_date", type: "string", required: true, desc: "ISO datetime" },
      { name: "pickup_location_id", type: "string", required: false, desc: "Pickup location UUID" },
      { name: "return_location_id", type: "string", required: false, desc: "Return location UUID" },
      { name: "customer", type: "object", required: true, desc: "{ first_name, last_name, phone, email?, address?, city?, country? }" },
      { name: "extras", type: "string[]", required: false, desc: "Array of rental extra UUIDs" },
      { name: "notes", type: "string", required: false, desc: "Booking notes" },
    ],
    exampleRequest: {
      action: "create_booking",
      tenant_slug: "my-rental-company",
      car_model_id: "uuid",
      pickup_date: "2026-03-01T09:00:00Z",
      return_date: "2026-03-05T09:00:00Z",
      pickup_location_id: "uuid",
      customer: { first_name: "John", last_name: "Doe", email: "john@example.com", phone: "+1234567890", address: "123 Main St", city: "Amsterdam" },
      extras: ["extra-uuid-1"],
      notes: "Late arrival",
    },
    exampleResponse: {
      success: true,
      reservation_number: "RES-ABC123",
      reservation_id: "uuid",
      contract_number: "CON-ABC123",
      invoice_number: "INV-ABC123",
      total_amount: 450.0,
      daily_rate: 75.0,
      rental_days: 5,
      subtotal: 375.0,
      tax_amount: 75.0,
      deposit_amount: 500,
      extras_total: 0,
      status: "confirmed",
    },
  },
  {
    action: "get_booking",
    title: "Get Booking",
    description: "Look up a booking by reservation number and customer email.",
    params: [
      { name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" },
      { name: "reservation_number", type: "string", required: true, desc: "Reservation number (e.g. RES-ABC123)" },
      { name: "email", type: "string", required: true, desc: "Customer email used during booking" },
    ],
    exampleRequest: { action: "get_booking", tenant_slug: "my-rental-company", reservation_number: "RES-ABC123", email: "john@example.com" },
    exampleResponse: { success: true, reservation: { id: "uuid", reservation_number: "RES-ABC123", status: "confirmed" } },
  },
  {
    action: "modify_booking",
    title: "Modify Booking",
    description: "Change the dates of an existing reservation. Recalculates pricing.",
    params: [
      { name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" },
      { name: "reservation_number", type: "string", required: true, desc: "Reservation number" },
      { name: "email", type: "string", required: true, desc: "Customer email for verification" },
      { name: "new_pickup_date", type: "string", required: true, desc: "New pickup date (ISO)" },
      { name: "new_return_date", type: "string", required: true, desc: "New return date (ISO)" },
    ],
    exampleRequest: { action: "modify_booking", tenant_slug: "my-rental-company", reservation_number: "RES-ABC123", email: "john@example.com", new_pickup_date: "2026-03-02T09:00:00Z", new_return_date: "2026-03-06T09:00:00Z" },
    exampleResponse: { success: true, message: "Reservation updated successfully", new_total: 450, new_days: 4, rental_days: 4 },
  },
  {
    action: "cancel_booking",
    title: "Cancel Booking",
    description: "Cancel an existing reservation.",
    params: [
      { name: "tenant_slug", type: "string", required: true, desc: "Your tenant slug" },
      { name: "reservation_number", type: "string", required: true, desc: "Reservation number" },
      { name: "email", type: "string", required: true, desc: "Customer email for verification" },
    ],
    exampleRequest: { action: "cancel_booking", tenant_slug: "my-rental-company", reservation_number: "RES-ABC123", email: "john@example.com" },
    exampleResponse: { success: true, message: "Reservation cancelled successfully" },
  },
];

function CodeBlock({ code, language = "json" }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative group">
      <pre className="bg-foreground text-background rounded-lg p-4 overflow-x-auto text-sm font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-2 right-2 h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-foreground"
        onClick={handleCopy}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
    </div>
  );
}

function EndpointCard({ endpoint }: { endpoint: typeof endpoints[0] }) {
  const [expanded, setExpanded] = useState(false);

  const curlExample = `curl -X POST ${API_BASE_URL} \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(endpoint.exampleRequest, null, 2)}'`;

  const jsExample = `const response = await fetch("${API_BASE_URL}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(${JSON.stringify(endpoint.exampleRequest, null, 4)})
});

const data = await response.json();
console.log(data);`;

  const pythonExample = `import requests

response = requests.post(
    "${API_BASE_URL}",
    json=${JSON.stringify(endpoint.exampleRequest, null, 4).replace(/"/g, '"').replace(/null/g, "None").replace(/true/g, "True").replace(/false/g, "False")}
)

data = response.json()
print(data)`;

  return (
    <Card className="border-border/50">
      <CardHeader
        className="cursor-pointer hover:bg-muted/30 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="font-mono text-xs bg-primary/10 text-primary border-primary/30">
              POST
            </Badge>
            <CardTitle className="text-base font-semibold">{endpoint.title}</CardTitle>
            <code className="text-xs text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded">{endpoint.action}</code>
          </div>
          {expanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </div>
        <p className="text-sm text-muted-foreground mt-1">{endpoint.description}</p>
      </CardHeader>

      {expanded && (
        <CardContent className="space-y-6 pt-0">
          {/* Parameters */}
          <div>
            <h4 className="text-sm font-semibold mb-3">Parameters</h4>
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/50">
                    <th className="text-left p-3 font-medium">Name</th>
                    <th className="text-left p-3 font-medium">Type</th>
                    <th className="text-left p-3 font-medium">Required</th>
                    <th className="text-left p-3 font-medium">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {endpoint.params.map((param, i) => (
                    <tr key={param.name} className={i % 2 === 0 ? "" : "bg-muted/20"}>
                      <td className="p-3 font-mono text-xs">{param.name}</td>
                      <td className="p-3 text-muted-foreground">{param.type}</td>
                      <td className="p-3">
                        {param.required ? (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0">required</Badge>
                        ) : (
                          <span className="text-muted-foreground text-xs">optional</span>
                        )}
                      </td>
                      <td className="p-3 text-muted-foreground">{param.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Code examples */}
          <div>
            <h4 className="text-sm font-semibold mb-3">Code Examples</h4>
            <Tabs defaultValue="curl" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="curl">cURL</TabsTrigger>
                <TabsTrigger value="javascript">JavaScript</TabsTrigger>
                <TabsTrigger value="python">Python</TabsTrigger>
              </TabsList>
              <TabsContent value="curl">
                <CodeBlock code={curlExample} language="bash" />
              </TabsContent>
              <TabsContent value="javascript">
                <CodeBlock code={jsExample} language="javascript" />
              </TabsContent>
              <TabsContent value="python">
                <CodeBlock code={pythonExample} language="python" />
              </TabsContent>
            </Tabs>
          </div>

          {/* Response example */}
          <div>
            <h4 className="text-sm font-semibold mb-3">Example Response</h4>
            <CodeBlock code={JSON.stringify(endpoint.exampleResponse, null, 2)} />
          </div>
        </CardContent>
      )}
    </Card>
  );
}

export default function ApiDocs() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-4 py-12">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-primary/10">
              <Code2 className="h-6 w-6 text-primary" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">Booking API</h1>
            <Badge className="text-xs">v1</Badge>
          </div>
          <p className="text-lg text-muted-foreground max-w-2xl">
            Integrate our booking engine into any website — Wix, WordPress, custom HTML, or any frontend framework. 
            All pricing, validation, and business logic runs server-side.
          </p>

          <div className="flex flex-wrap gap-6 mt-8">
            <div className="flex items-center gap-2 text-sm">
              <Globe className="h-4 w-4 text-primary" />
              <span className="text-muted-foreground">Single endpoint, action-based routing</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Shield className="h-4 w-4 text-primary" />
              <span className="text-muted-foreground">Server-side pricing — no manipulation</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Zap className="h-4 w-4 text-primary" />
              <span className="text-muted-foreground">Rate limited: 30 req / 15 min</span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-10 space-y-10">
        {/* Base URL */}
        <section>
          <h2 className="text-xl font-semibold mb-4">Base URL</h2>
          <CodeBlock code={`POST ${API_BASE_URL}`} />
          <p className="text-sm text-muted-foreground mt-3">
            All requests are <code className="bg-muted px-1.5 py-0.5 rounded text-xs">POST</code> with a JSON body containing an <code className="bg-muted px-1.5 py-0.5 rounded text-xs">action</code> field and your <code className="bg-muted px-1.5 py-0.5 rounded text-xs">tenant_slug</code>.
          </p>
        </section>

        {/* Quick start */}
        <section>
          <h2 className="text-xl font-semibold mb-4">Quick Start</h2>
          <Card>
            <CardContent className="pt-6 space-y-4">
              <p className="text-sm text-muted-foreground">
                Here's a minimal example to list available vehicles and create a booking:
              </p>
              <CodeBlock code={`// 1. List available vehicles
const vehicles = await fetch("${API_BASE_URL}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "get_vehicles",
    tenant_slug: "your-slug",
    pickup_date: "2026-03-01",
    return_date: "2026-03-05"
  })
}).then(r => r.json());

// 2. Create a booking with the first available model
const booking = await fetch("${API_BASE_URL}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "create_booking",
    tenant_slug: "your-slug",
    car_model_id: vehicles.vehicles[0].id,
    pickup_date: "2026-03-01T09:00:00Z",
    return_date: "2026-03-05T09:00:00Z",
    customer: {
      first_name: "John",
      last_name: "Doe",
      phone: "+1234567890",
      email: "john@example.com"
    }
  })
}).then(r => r.json());

console.log(booking.reservation_number); // "RES-ABC123"`} language="javascript" />
            </CardContent>
          </Card>
        </section>

        {/* Embeddable Widgets */}
        <section>
          <h2 className="text-xl font-semibold mb-4">🔌 Embeddable Widgets (No Code Needed)</h2>
          <Card>
            <CardContent className="pt-6 space-y-6">
              <p className="text-sm text-muted-foreground">
                Want to skip the coding? Use our ready-made embeddable widgets. Just paste a small snippet into your website and you're done — fully styled, responsive, and branded with your colors. Works on <strong>WordPress, Wix, Squarespace</strong>, and any HTML website.
              </p>

              <div className="bg-primary/5 border border-primary/20 rounded-lg p-4">
                <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
                  <span className="bg-primary text-primary-foreground text-xs px-2 py-0.5 rounded">WordPress</span>
                  How to embed in WordPress
                </h4>
                <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
                  <li>Add a <strong>Custom HTML</strong> block (not a text block)</li>
                  <li>Paste the snippet below</li>
                  <li>Replace <code className="bg-muted px-1.5 py-0.5 rounded text-xs">your-slug</code> with your actual tenant slug</li>
                  <li>Publish — done!</li>
                </ol>
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">⭐ Recommended: Hero + Vehicle Grid</h4>
                <p className="text-sm text-muted-foreground mb-2">
                  The most popular setup — a search bar at the top where visitors pick dates, and a filterable vehicle grid below. When the user searches, the grid automatically updates to show only available cars.
                </p>
                <CodeBlock code={`<!-- Hero Search Bar -->
<div data-suavefleet data-tenant="your-slug" data-widget="hero"></div>

<!-- Vehicle Grid (auto-filters when hero is used) -->
<div data-suavefleet data-tenant="your-slug" data-widget="vehicles"></div>

<script src="${API_BASE_URL}?action=get_embed_script&tenant_slug=your-slug"></script>`} language="html" />
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">🔍 Hero Search Bar Widget</h4>
                <p className="text-sm text-muted-foreground mb-2">
                  A standalone date picker bar — perfect for embedding in your hero section. Visitors pick pickup/return dates, times, and location, then click "Search Cars". If a vehicles widget exists on the same page, results update automatically.
                </p>
                <CodeBlock code={`<!-- Hero Date Picker -->
<div data-suavefleet data-tenant="your-slug" data-widget="hero"></div>
<script src="${API_BASE_URL}?action=get_embed_script&tenant_slug=your-slug"></script>`} language="html" />
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">🚗 Vehicle Showcase Widget</h4>
                <p className="text-sm text-muted-foreground mb-2">
                  Display your fleet as beautifully styled cards with built-in filters for category, transmission, fuel type, and price range. Optionally link "Book Now" buttons to your booking page.
                </p>
                <CodeBlock code={`<!-- Vehicle Fleet Widget -->
<div data-suavefleet data-tenant="your-slug" data-widget="vehicles" data-booking-url="https://yoursite.com/book"></div>
<script src="${API_BASE_URL}?action=get_embed_script&tenant_slug=your-slug"></script>`} language="html" />
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">📋 Full Booking Widget</h4>
                <p className="text-sm text-muted-foreground mb-2">
                  A complete booking experience: date selection → vehicle browsing → extras → customer form → confirmation. All in one embed.
                </p>
                <CodeBlock code={`<!-- Full Booking Widget -->
<div data-suavefleet data-tenant="your-slug" data-widget="booking"></div>
<script src="${API_BASE_URL}?action=get_embed_script&tenant_slug=your-slug"></script>`} language="html" />
              </div>

              <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground space-y-2">
                <p><strong className="text-foreground">💡 Tips:</strong></p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Widgets automatically use your brand colors from your account settings</li>
                  <li>The <code className="bg-muted px-1 rounded text-xs">hero</code> and <code className="bg-muted px-1 rounded text-xs">vehicles</code> widgets communicate automatically — search in the hero filters the vehicle grid below</li>
                  <li>The vehicle grid includes built-in filters for category, transmission, fuel type, and max price</li>
                  <li>You only need one <code className="bg-muted px-1 rounded text-xs">&lt;script&gt;</code> tag even with multiple widgets on the same page</li>
                  <li>Remove the <code className="bg-muted px-1 rounded text-xs">data-booking-url</code> attribute on the vehicles widget to open the full booking flow inline</li>
                </ul>
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">🎨 Widget Styling (Advanced)</h4>
                <p className="text-sm text-muted-foreground mb-2">
                  Widgets inherit styling from your settings automatically. For per-instance overrides, use <code className="bg-muted px-1.5 py-0.5 rounded text-xs">data-*</code> attributes:
                </p>
                <CodeBlock code={`<div data-suavefleet
     data-tenant="your-slug"
     data-widget="hero"
     data-primary-color="#E63946"
     data-secondary-color="#f1faee"
     data-text-color="#1d3557"
     data-border-radius="8"
     data-font="Poppins"
     data-button-style="pill">
</div>`} language="html" />
                <div className="mt-3 border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/50">
                        <th className="text-left p-3 font-medium">Attribute</th>
                        <th className="text-left p-3 font-medium">Description</th>
                        <th className="text-left p-3 font-medium">Default</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { attr: "data-primary-color", desc: "Button & accent color (hex)", def: "Your saved setting or brand color" },
                        { attr: "data-secondary-color", desc: "Background tint (hex)", def: "#f8fafc" },
                        { attr: "data-text-color", desc: "Body text color (hex)", def: "#1e293b" },
                        { attr: "data-border-radius", desc: "Corner rounding (0–24 px)", def: "12" },
                        { attr: "data-font", desc: "Font family (Inter, Roboto, Poppins, Open Sans)", def: "System default" },
                        { attr: "data-button-style", desc: "rounded | square | pill", def: "rounded" },
                        { attr: "data-show-logo", desc: "true | false", def: "true" },
                      ].map((row, i) => (
                        <tr key={row.attr} className={i % 2 === 0 ? "" : "bg-muted/20"}>
                          <td className="p-3 font-mono text-xs">{row.attr}</td>
                          <td className="p-3 text-muted-foreground">{row.desc}</td>
                          <td className="p-3 text-muted-foreground">{row.def}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  Data attributes override saved settings from your dashboard. Configure defaults in <strong>Settings → Website → Widget Appearance</strong>.
                </p>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Error codes */}
        <section>
          <h2 className="text-xl font-semibold mb-4">Error Handling</h2>
          <Card>
            <CardContent className="pt-6">
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/50">
                      <th className="text-left p-3 font-medium">Status</th>
                      <th className="text-left p-3 font-medium">Meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { code: "200", desc: "Success" },
                      { code: "201", desc: "Created (booking created)" },
                      { code: "400", desc: "Bad request — missing or invalid parameters" },
                      { code: "404", desc: "Not found — tenant, vehicle, or reservation doesn't exist" },
                      { code: "405", desc: "Method not allowed — use POST" },
                      { code: "409", desc: "Conflict — vehicle not available for selected dates" },
                      { code: "429", desc: "Rate limited — too many requests" },
                      { code: "500", desc: "Server error" },
                    ].map((row, i) => (
                      <tr key={row.code} className={i % 2 === 0 ? "" : "bg-muted/20"}>
                        <td className="p-3 font-mono">
                          <Badge variant={row.code.startsWith("2") ? "default" : "destructive"} className="text-xs">
                            {row.code}
                          </Badge>
                        </td>
                        <td className="p-3 text-muted-foreground">{row.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4">
                <p className="text-sm text-muted-foreground mb-2">All error responses have this shape:</p>
                <CodeBlock code={`{ "success": false, "error": "Human-readable error message" }`} />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Endpoints */}
        <section>
          <h2 className="text-xl font-semibold mb-4">Endpoints</h2>
          <div className="space-y-4">
            {endpoints.map((ep) => (
              <EndpointCard key={ep.action} endpoint={ep} />
            ))}
          </div>
        </section>

        {/* Footer */}
        <div className="border-t pt-8 pb-12 text-center text-sm text-muted-foreground">
          <p>Need help? Contact your platform administrator for support.</p>
        </div>
      </div>
    </div>
  );
}
