import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Car, BarChart3, Calendar, FileText, Shield, Users, Zap, Globe,
  CheckCircle, ArrowRight, ChevronRight, Sparkles, Clock, CreditCard, MessageCircle
} from "lucide-react";
import suaveLogoImg from "@/assets/suavecars-logo.png";
import screenshotDashboard from "@/assets/screenshot-dashboard.png";
import screenshotReservations from "@/assets/screenshot-reservations.png";
import screenshotFleet from "@/assets/screenshot-fleet.png";

const screenshots = [
  { src: screenshotDashboard, title: "Dashboard Overview", description: "See today's activity, upcoming reservations, and alerts — all at a glance." },
  { src: screenshotReservations, title: "Reservation Management", description: "View full reservation details, vehicle info, extras, and pricing in one dialog." },
  { src: screenshotFleet, title: "Fleet Overview", description: "Monitor your entire fleet — license plates, mileage, maintenance status, and availability." },
];

const features = [
  {
    icon: Calendar,
    title: "Smart Reservations",
    description: "Automated booking system with real-time availability, seasonal pricing, and instant customer confirmations.",
  },
  {
    icon: Car,
    title: "Fleet Management",
    description: "Track every vehicle — maintenance schedules, insurance, road tax, mileage, and damage reports in one place.",
  },
  {
    icon: FileText,
    title: "Digital Contracts",
    description: "Generate contracts instantly with digital signatures, automated PDF attachments, and email delivery.",
  },
  {
    icon: CreditCard,
    title: "Invoicing & Payments",
    description: "Create rental, deposit, and damage invoices. Track payment status and financial summaries at a glance.",
  },
  {
    icon: Users,
    title: "Client Management",
    description: "Complete customer profiles with rental history, license details, and communication logs.",
  },
  {
    icon: Globe,
    title: "Branded Website",
    description: "Your own customer-facing booking site with your logo, colors, and fleet — ready to go live.",
  },
];

const steps = [
  { number: "01", title: "Set Up Your Fleet", description: "Add your vehicles, set daily rates, and configure seasonal pricing." },
  { number: "02", title: "Customize Your Brand", description: "Upload your logo, choose colors, and personalize your booking website." },
  { number: "03", title: "Start Renting", description: "Accept bookings online, manage contracts, and track everything from your dashboard." },
];

const XCG_RATE = 1.79;

const pricingTiers = [
  { range: "1–10 cars", usd: 5.60 },
  { range: "11–25 cars", usd: 5.30 },
  { range: "26–50 cars", usd: 5.00 },
  { range: "51–100 cars", usd: 4.75 },
];

const includedFeatures = [
  "Unlimited bookings",
  "Unlimited clients",
  "Digital contracts & e-signatures",
  "Invoicing & payment tracking",
  "Branded booking website",
  "Custom domain support",
  "Damage & maintenance tracking",
  "Email notifications",
  "Multi-location support",
  "24/7 customer support",
];

export default function MarketingHome() {
  const [showXCG, setShowXCG] = useState(false);
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full backdrop-blur-lg border-b border-border bg-background/95">
        <div className="container flex h-16 md:h-20 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-3">
            <img src={suaveLogoImg} alt="SuaveCars" className="h-10 md:h-12 w-auto" />
          </Link>
          <nav className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Features</a>
            <a href="#how-it-works" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">How It Works</a>
            <a href="#pricing" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Pricing</a>
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/auth">Sign In</Link>
            </Button>
            <Button asChild size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link to="/demo">View Demo</Link>
            </Button>
          </nav>
          <div className="flex md:hidden items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/auth">Sign In</Link>
            </Button>
            <Button asChild size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link to="/demo">Demo</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/90 to-accent/80" />
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -top-1/2 -right-1/4 w-full h-full rounded-full bg-accent/10" />
          <div className="absolute -bottom-1/2 -left-1/4 w-3/4 h-full rounded-full bg-accent/10" />
        </div>

        <div className="container relative py-24 md:py-36 lg:py-44 px-4">
          <div className="max-w-4xl mx-auto text-center">
            <Badge className="mb-6 bg-accent/20 text-primary-foreground border-0">
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Car Rental Software
            </Badge>

            <h1 className="text-4xl md:text-6xl lg:text-7xl font-extrabold tracking-tight mb-6 leading-[1.1] text-primary-foreground">
              Run Your Rental Business{" "}
              <span className="text-accent">Smarter</span>
            </h1>

            <p className="text-lg md:text-xl lg:text-2xl mb-10 max-w-2xl mx-auto font-light text-primary-foreground/85">
              All-in-one platform to manage your fleet, bookings, contracts, and payments — with a branded website for your customers.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button
                asChild
                size="lg"
                className="w-full sm:w-auto text-base sm:text-lg px-6 sm:px-8 py-5 sm:py-6 rounded-full font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all bg-white text-primary hover:bg-white/90"
              >
                <Link to="/demo" className="flex items-center gap-2">
                  See It In Action
                  <ArrowRight className="h-5 w-5" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                className="w-full sm:w-auto text-base sm:text-lg px-6 sm:px-8 py-5 sm:py-6 rounded-full font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all bg-[#25D366] text-white border-0 hover:bg-[#20BD5A]"
              >
                <a href="https://wa.me/59995113479?text=Hi%2C%20I'm%20interested%20in%20SuaveCars%20rental%20software!" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5" />
                  Contact Us on WhatsApp
                </a>
              </Button>
            </div>

            {/* Social proof */}
            <div className="mt-12 flex flex-wrap items-center justify-center gap-6 text-primary-foreground/60 text-sm">
              <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-accent" /> Personal onboarding</span>
              <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-accent" /> Free consultation</span>
              <span className="flex items-center gap-1.5"><CheckCircle className="h-4 w-4 text-accent" /> Setup in minutes</span>
            </div>
          </div>
        </div>

        <div className="absolute bottom-0 left-0 right-0 h-16 md:h-24">
          <svg viewBox="0 0 1440 100" fill="none" className="absolute bottom-0 w-full h-full" preserveAspectRatio="none">
            <path d="M0 50C360 100 720 0 1080 50C1260 75 1380 75 1440 60V100H0V50Z" className="fill-background" />
          </svg>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 md:py-28">
        <div className="container px-4">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge className="mb-4 bg-accent/10 text-accent border-0">
              <Zap className="h-3.5 w-3.5 mr-1.5" />
              Features
            </Badge>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
              Everything You Need to Run a Rental Business
            </h2>
            <p className="text-lg text-muted-foreground">
              From fleet tracking to customer invoicing — manage your entire operation from one dashboard.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {features.map((feature, i) => (
              <div
                key={i}
                className="group relative p-8 rounded-2xl border border-border bg-card hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
              >
                <div className="h-14 w-14 rounded-xl bg-accent/10 text-accent flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <feature.icon className="h-7 w-7" />
                </div>
                <h3 className="text-xl font-bold mb-2">{feature.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 md:py-28 bg-muted">
        <div className="container px-4">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge className="mb-4 bg-accent/10 text-accent border-0">
              <Clock className="h-3.5 w-3.5 mr-1.5" />
              How It Works
            </Badge>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
              Go Live in Three Steps
            </h2>
            <p className="text-lg text-muted-foreground">
              Get your rental business online and taking bookings in minutes, not months.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12 max-w-5xl mx-auto">
            {steps.map((step, i) => (
              <div key={i} className="relative text-center">
                <div className="text-6xl font-extrabold text-accent/15 mb-4">{step.number}</div>
                <h3 className="text-xl font-bold mb-2">{step.title}</h3>
                <p className="text-muted-foreground">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Screenshots Showcase */}
      <section className="py-20 md:py-28">
        <div className="container px-4">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge className="mb-4 bg-accent/10 text-accent border-0">
              <BarChart3 className="h-3.5 w-3.5 mr-1.5" />
              Platform Preview
            </Badge>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
              See What You Get
            </h2>
            <p className="text-lg text-muted-foreground">
              A powerful admin dashboard built for car rental businesses — intuitive, fast, and complete.
            </p>
          </div>

          <div className="space-y-16 max-w-5xl mx-auto">
            {screenshots.map((shot, i) => (
              <div key={i} className={`flex flex-col ${i % 2 === 1 ? 'md:flex-row-reverse' : 'md:flex-row'} items-center gap-8 lg:gap-12`}>
                <div className="md:w-2/3">
                  <div className="rounded-xl overflow-hidden shadow-2xl border border-border">
                    <img src={shot.src} alt={shot.title} className="w-full h-auto" loading="lazy" />
                  </div>
                </div>
                <div className="md:w-1/3 text-center md:text-left">
                  <h3 className="text-2xl font-bold mb-3">{shot.title}</h3>
                  <p className="text-muted-foreground leading-relaxed">{shot.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="py-20 md:py-28">
        <div className="container px-4">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <Badge className="mb-4 bg-accent/10 text-accent border-0">
              <CreditCard className="h-3.5 w-3.5 mr-1.5" />
              Pricing
            </Badge>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-4">
              Per-Vehicle Pricing
            </h2>
            <p className="text-lg text-muted-foreground">
              Scale with your business — the more cars, the better the deal
            </p>
            {/* Currency toggle */}
            <div className="flex items-center justify-center gap-3 mt-6">
              <Label htmlFor="currency-toggle" className={`text-sm font-medium ${!showXCG ? 'text-foreground' : 'text-muted-foreground'}`}>USD</Label>
              <Switch id="currency-toggle" checked={showXCG} onCheckedChange={setShowXCG} />
              <Label htmlFor="currency-toggle" className={`text-sm font-medium ${showXCG ? 'text-foreground' : 'text-muted-foreground'}`}>XCG</Label>
            </div>
          </div>

          <div className="max-w-4xl mx-auto">
            <div className="relative p-5 sm:p-8 md:p-10 rounded-2xl border-2 border-accent/30 bg-card shadow-xl">
              <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-accent text-accent-foreground">
                Most Popular
              </Badge>

              {/* Pricing tiers */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mb-8">
                {pricingTiers.map((tier, i) => {
                  const price = showXCG ? (tier.usd * XCG_RATE).toFixed(2) : tier.usd.toFixed(2);
                  const symbol = showXCG ? "ƒ" : "$";
                  return (
                    <div key={i} className="text-center p-3 sm:p-4 rounded-xl bg-muted/50 border border-border">
                      <div className="text-xs text-muted-foreground mb-1 sm:mb-2">{tier.range}</div>
                      <div className="text-xl sm:text-2xl md:text-3xl font-extrabold text-primary">
                        {symbol}{price}
                      </div>
                      <div className="text-xs text-muted-foreground">/car/mo</div>
                    </div>
                  );
                })}
                <div className="text-center p-3 sm:p-4 rounded-xl bg-accent/10 border-2 border-accent">
                  <div className="text-xs text-accent font-medium mb-1 sm:mb-2">100+ cars</div>
                  <div className="text-xl sm:text-2xl md:text-3xl font-extrabold text-accent">Custom</div>
                  <div className="text-xs text-muted-foreground">&nbsp;</div>
                </div>
              </div>

              <div className="border-t border-border pt-8">
                <h4 className="text-center font-bold mb-6">Everything included:</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto mb-8">
                  {includedFeatures.map((item, i) => (
                    <div key={i} className="flex items-center gap-3 text-sm">
                      <CheckCircle className="h-5 w-5 text-accent shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-center">
                <Button asChild size="lg" className="bg-[#25D366] text-white hover:bg-[#20BD5A] rounded-full font-semibold px-10">
                  <a href="https://wa.me/59995113479?text=Hi%2C%20I'm%20interested%20in%20SuaveCars%20rental%20software!" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                    <MessageCircle className="h-5 w-5" />
                    Get in Touch on WhatsApp
                  </a>
                </Button>
                <p className="text-xs text-muted-foreground mt-3">Personal onboarding • Free consultation</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 md:py-28 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-primary to-accent/80" />
        <div className="container relative text-center px-4">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-6 text-primary-foreground">
              Ready to Modernize Your Rental Business?
            </h2>
            <p className="text-lg md:text-xl mb-10 text-primary-foreground/85">
              Join rental companies already using SuaveCars to streamline operations and grow their business.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button
                asChild
                size="lg"
                className="w-full sm:w-auto text-base sm:text-lg px-6 sm:px-8 py-5 sm:py-6 rounded-full font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all bg-[#25D366] text-white hover:bg-[#20BD5A]"
              >
                <a href="https://wa.me/59995113479?text=Hi%2C%20I'm%20interested%20in%20SuaveCars%20rental%20software!" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5" />
                  Contact Us on WhatsApp
                </a>
              </Button>
              <Button
                asChild
                size="lg"
                className="w-full sm:w-auto text-base sm:text-lg px-6 sm:px-8 py-5 sm:py-6 rounded-full font-semibold border-2 border-white text-white bg-transparent hover:bg-white/20"
              >
                <Link to="/demo">View Live Demo</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-primary text-primary-foreground">
        <div className="container py-12 md:py-16 px-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div className="space-y-4">
              <Link to="/" className="flex items-center gap-3">
                <img src={suaveLogoImg} alt="SuaveCars" className="h-10 w-auto brightness-0 invert" />
              </Link>
              <p className="text-primary-foreground/70 text-sm leading-relaxed">
                All-in-one car rental management software. Manage your fleet, bookings, and customers from a single platform.
              </p>
            </div>
            <div className="space-y-4">
              <h3 className="font-bold">Product</h3>
              <ul className="space-y-2 text-primary-foreground/70 text-sm">
                <li><a href="#features" className="hover:text-primary-foreground transition-colors">Features</a></li>
                <li><a href="#pricing" className="hover:text-primary-foreground transition-colors">Pricing</a></li>
                <li><Link to="/demo" className="hover:text-primary-foreground transition-colors">Live Demo</Link></li>
              </ul>
            </div>
            <div className="space-y-4">
              <h3 className="font-bold">Account</h3>
              <ul className="space-y-2 text-primary-foreground/70 text-sm">
                <li><Link to="/admin/auth" className="hover:text-primary-foreground transition-colors">Sign In</Link></li>
                <li><a href="https://wa.me/59995113479?text=Hi%2C%20I'm%20interested%20in%20SuaveCars%20rental%20software!" target="_blank" rel="noopener noreferrer" className="hover:text-primary-foreground transition-colors">Contact Us</a></li>
              </ul>
            </div>
          </div>
          <div className="mt-12 pt-8 border-t border-primary-foreground/15 text-center text-primary-foreground/50 text-sm">
            © {new Date().getFullYear()} SuaveCars. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
