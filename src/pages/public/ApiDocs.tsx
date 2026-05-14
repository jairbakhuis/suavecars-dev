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
      { name: "pickup_location_details", type: "string", required: false, desc: "Address/hotel details when location requires it" },
      { name: "customer", type: "object", required: true, desc: "{ first_name*, last_name*, phone*, email*, driver_license_number*, driver_license_expiry*, address?, city?, country? }" },
      { name: "extras", type: "string[]", required: false, desc: "Array of rental extra UUIDs" },
      { name: "notes", type: "string", required: false, desc: "Booking notes" },
      { name: "has_separate_biller", type: "boolean", required: false, desc: "Whether to bill a different person/company" },
      { name: "biller_name", type: "string", required: false, desc: "Name of the biller (when has_separate_biller is true)" },
      { name: "biller_email", type: "string", required: false, desc: "Email of the biller" },
      { name: "biller_address", type: "string", required: false, desc: "Address of the biller" },
    ],
    exampleRequest: {
      action: "create_booking",
      tenant_slug: "my-rental-company",
      car_model_id: "uuid",
      pickup_date: "2026-03-01T09:00:00Z",
      return_date: "2026-03-05T09:00:00Z",
      pickup_location_id: "uuid",
      customer: {
        first_name: "John",
        last_name: "Doe",
        email: "john@example.com",
        phone: "+1234567890",
        driver_license_number: "NL1234567",
        driver_license_expiry: "2028-06-15",
        address: "123 Main St",
        city: "Amsterdam",
        country: "Netherlands",
      },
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
        aria-label={copied ? "Copied" : "Copy code"}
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

        {/* WordPress / Easy Embed */}
        <section>
          <h2 className="text-xl font-semibold mb-4">🌐 WordPress / Site Builder Embed (Recommended)</h2>
          <Card>
            <CardContent className="pt-6 space-y-6">
              <div className="bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 rounded-lg p-4">
                <p className="text-sm font-semibold text-green-800 dark:text-green-200 mb-1">✅ Works on WordPress, Wix, Squarespace — no plugins needed</p>
                <p className="text-sm text-green-700 dark:text-green-300">
                  WordPress themes often strip <code className="bg-green-100 dark:bg-green-900 px-1 rounded text-xs">&lt;iframe&gt;</code> tags from page content. Use the <strong>Script Loader</strong> method below — it works everywhere.
                </p>
              </div>

              <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-4 space-y-3">
                <p className="text-sm font-semibold text-blue-800 dark:text-blue-200">🚀 How It Works</p>
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  Add a <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded text-xs">&lt;div&gt;</code> with data attributes + one script tag. The loader creates an auto-resizing iframe. Clicking <strong>"Book Now"</strong> on a vehicle opens the full booking form <strong>inline on your page</strong> — visitors never leave your website.
                </p>
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">🔍 Hero Search Bar</h4>
                <CodeBlock code={`<div data-sf-tenant="your-slug" data-sf-widget="hero" data-sf-height="200"></div>
<script src="${API_BASE_URL}?action=loader"></script>`} language="html" />
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">🚗 Vehicle Grid (with inline booking)</h4>
                <p className="text-sm text-muted-foreground mb-2">
                  Displays your fleet. Clicking "Book Now" opens the full booking form inside the widget — the entire experience stays on your page.
                </p>
                <CodeBlock code={`<div data-sf-tenant="your-slug" data-sf-widget="vehicles"></div>
<script src="${API_BASE_URL}?action=loader"></script>`} language="html" />
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">📐 Multiple Widgets on One Page</h4>
                <p className="text-sm text-muted-foreground mb-2">Add multiple divs — only one script tag needed. The hero search filters the vehicle grid automatically:</p>
                <CodeBlock code={`<div data-sf-tenant="your-slug" data-sf-widget="hero" data-sf-height="200"></div>
<div data-sf-tenant="your-slug" data-sf-widget="vehicles"></div>
<script src="${API_BASE_URL}?action=loader"></script>`} language="html" />
              </div>

              <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground space-y-2">
                <p><strong className="text-foreground">💡 Tips:</strong></p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Replace <code className="bg-muted px-1 rounded text-xs">your-slug</code> with your actual tenant slug</li>
                  <li>The script URL has <strong>no &amp; characters</strong> — works in WordPress, Elementor, WPCode, any editor</li>
                  <li>Widgets automatically use your brand colors and auto-resize</li>
                  <li>Only include the <code className="bg-muted px-1 rounded text-xs">&lt;script&gt;</code> tag once per page</li>
                  <li><strong>Booking stays on your site</strong> — visitors complete the entire flow without being redirected</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Script-based Widgets (Advanced) */}
        <section>
          <h2 className="text-xl font-semibold mb-4">🔌 Script-Based Widgets (Advanced)</h2>
          <Card>
            <CardContent className="pt-6 space-y-6">
              <p className="text-sm text-muted-foreground">
                For full control (inter-widget communication, inline booking), use the script method. Requires your site to allow external JavaScript — <strong>may not work on WordPress</strong>.
              </p>

              <div>
                <h4 className="text-sm font-semibold mb-2">⭐ Hero + Vehicle Grid</h4>
                <CodeBlock code={`<!-- Hero Search Bar -->
<div data-suavefleet data-tenant="your-slug" data-widget="hero"></div>

<!-- Vehicle Grid (auto-filters when hero is used) -->
<div data-suavefleet data-tenant="your-slug" data-widget="vehicles"></div>

<script src="${API_BASE_URL}?action=get_embed_script&tenant_slug=your-slug"></script>`} language="html" />
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">📋 Full Booking Widget</h4>
                <CodeBlock code={`<div data-suavefleet data-tenant="your-slug" data-widget="booking"></div>
<script src="${API_BASE_URL}?action=get_embed_script&tenant_slug=your-slug"></script>`} language="html" />
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">🎨 Widget Styling</h4>
                <CodeBlock code={`<div data-suavefleet data-tenant="your-slug" data-widget="hero"
     data-primary-color="#E63946" data-border-radius="8"
     data-font="Poppins" data-button-style="pill">
</div>`} language="html" />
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
