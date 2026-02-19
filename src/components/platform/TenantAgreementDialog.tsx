import { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import { InlineSignaturePad } from "@/components/reservations/wizard/InlineSignaturePad";
import { useSignAgreement } from "@/hooks/use-tenant-agreement";
import { Loader2, FileText, AlertCircle, CheckCircle2 } from "lucide-react";
import bmcLogo from "@/assets/bmc-logo.png";

interface TenantAgreementDialogProps {
  tenantId: string;
  businessName: string;
  onSigned: () => void;
}

export function TenantAgreementDialog({ tenantId, businessName, onSigned }: TenantAgreementDialogProps) {
  const [repName, setRepName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signAgreement = useSignAgreement();

  const handleSubmit = async () => {
    setError(null);
    if (!repName.trim()) { setError("Please enter the authorized representative name."); return; }
    if (!signature) { setError("Please draw your signature above."); return; }
    if (!agreed) { setError("Please accept the Terms of Service to continue."); return; }

    try {
      await signAgreement.mutateAsync({
        tenantId,
        businessName,
        signedByName: repName.trim(),
        signatureDataUrl: signature,
      });
      onSigned();
    } catch (err: any) {
      setError(err?.message || "An error occurred. Please try again.");
    }
  };

  return (
    <Dialog open modal>
      <DialogContent
        className="max-w-3xl w-full max-h-[95vh] flex flex-col p-0 gap-0"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Header */}
        <div className="flex items-center gap-3 p-6 border-b shrink-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
            <FileText className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Service Agreement</h2>
            <p className="text-sm text-muted-foreground">Please read and sign before accessing your dashboard</p>
          </div>
        </div>

        {/* Scrollable ToS content */}
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-6 space-y-5">
            {/* Logo + title */}
            <div className="flex flex-col items-center gap-3 pb-4 border-b">
              <img src={bmcLogo} alt="Bakhuis Management & Consultancy" className="h-14 w-auto object-contain" />
              <div className="text-center">
                <h3 className="text-base font-bold uppercase tracking-wide">SUAVECARS — TERMS OF SERVICE AGREEMENT</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Effective Date: {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })} · Legal Entity: Bakhuis Management & Consultancy · KvK, The Netherlands
                </p>
              </div>
            </div>

            {/* ToS text */}
            <div className="space-y-4 text-sm leading-relaxed">
              <Section title="1. Introduction">
                <p>This Terms of Service Agreement ("Agreement") is entered into between <strong>Bakhuis Management & Consultancy</strong>, operating under the trade name Suavecars ("Suavecars", "we", "us", "our") and the registering car rental company or individual ("Customer", "you", "your").</p>
                <p>By registering an account on Suavecars and accepting these Terms, you agree to be legally bound by this Agreement.</p>
              </Section>

              <Section title="2. Services Provided">
                <p>Suavecars provides a car rental management platform that includes, but is not limited to: online booking system, branded booking website, digital contracts & e-signatures, damage & maintenance tracking, invoicing & payment tracking, multi-location support, email notifications, customer management, and 24/7 support (where applicable).</p>
              </Section>

              <Section title="3. Pricing & Subscription Fees">
                <p><strong>3.1 Per Car Monthly Fee</strong> — The Customer agrees to pay a monthly subscription fee based on the number of active vehicles:</p>
                <ul className="list-disc pl-5 space-y-1 mt-1">
                  <li>1–10 cars: USD $5.60 per car/month</li>
                  <li>11–25 cars: USD $5.30 per car/month</li>
                  <li>26–50 cars: USD $5.00 per car/month</li>
                  <li>51–100 cars: USD $4.75 per car/month</li>
                  <li>100+ cars: Custom pricing upon agreement</li>
                </ul>
                <p className="mt-2">Pricing may alternatively be charged in XCG (Caribbean Guilder), starting from XCG 10 per car per month.</p>
                <p className="mt-2"><strong>3.2 Taxes (6% O.B.)</strong> — All prices are exclusive of 6% O.B. (Omzetbelasting Curaçao) where applicable. If the Customer is established in Curaçao or where O.B. is legally applicable, Suavecars will add 6% O.B. to invoices per Curaçao tax regulations.</p>
                <p className="mt-2"><strong>3.3</strong> An "active car" is any vehicle added to the system and available for booking during a billing period. Billing is calculated monthly.</p>
              </Section>

              <Section title="4. Invoicing & Payment Terms">
                <p><strong>4.1 Monthly Invoicing Authorization</strong> — By accepting this Agreement, the Customer expressly authorizes Suavecars to issue monthly invoices, calculate fees based on active vehicles, include applicable taxes (including 6% O.B.), and send invoices electronically.</p>
                <p className="mt-2"><strong>4.2 Payment Term</strong> — Invoices are payable within 14 days from invoice date unless otherwise agreed in writing.</p>
                <p className="mt-2"><strong>4.3 Late Payment</strong> — Failure to pay may result in temporary suspension of the account, restricted access to bookings, administrative fees, and statutory interest charges. Access may remain suspended until all outstanding amounts are settled.</p>
                <p className="mt-2"><strong>4.4 Currency</strong> — Invoices may be issued in USD or XCG depending on agreed billing setup.</p>
              </Section>

              <Section title="5. Term & Termination">
                <p>This Agreement starts upon account registration and remains active until terminated. The Customer may terminate with 30 days written notice. Outstanding fees remain payable. Suavecars reserves the right to suspend or terminate access in case of non-payment, breach of Terms, or platform misuse.</p>
              </Section>

              <Section title="6. Platform Usage Responsibilities">
                <p>The Customer agrees to provide accurate business information, maintain proper vehicle insurance, comply with local rental regulations, and use the platform in good faith. Suavecars is not responsible for disputes between rental companies and renters.</p>
              </Section>

              <Section title="7. Limitation of Liability">
                <p>Suavecars is not liable for loss of rental income, downtime beyond reasonable control, third-party service interruptions, or indirect/consequential damages. Maximum liability shall not exceed the total subscription fees paid by Customer in the preceding three (3) months.</p>
              </Section>

              <Section title="8. Data & Privacy">
                <p>Suavecars may process and store customer and booking data to provide services. Data will not be sold to third parties. Processing is done in accordance with applicable data protection laws.</p>
              </Section>

              <Section title="9. Modifications">
                <p>Suavecars may modify pricing or terms with 30 days written notice. Continued use constitutes acceptance of updated terms.</p>
              </Section>

              <Section title="10. Governing Law">
                <p>This Agreement shall be governed by the laws applicable to the registered entity of Bakhuis Management & Consultancy. Disputes shall be submitted to the competent court within the applicable jurisdiction.</p>
              </Section>

              <Section title="11. Acceptance">
                <p>By digitally signing this Agreement, the Customer confirms that they are authorized to bind their business, they agree to the pricing structure, they authorize Suavecars to issue monthly invoices, they accept applicable 6% O.B. where required, and they agree to these Terms of Service.</p>
              </Section>
            </div>

            {/* Signature form */}
            <div className="border rounded-xl p-5 space-y-4 bg-muted/20 mt-6">
              <h4 className="font-semibold text-sm flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Digital Signature
              </h4>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Business Name</Label>
                  <Input value={businessName} disabled className="bg-muted" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="repName">Authorized Representative Name <span className="text-destructive">*</span></Label>
                  <Input
                    id="repName"
                    placeholder="Full name"
                    value={repName}
                    onChange={(e) => setRepName(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Signature <span className="text-destructive">*</span></Label>
                <InlineSignaturePad onSignatureChange={setSignature} />
              </div>

              <div className="flex items-start gap-3 pt-1">
                <Checkbox
                  id="agree"
                  checked={agreed}
                  onCheckedChange={(v) => setAgreed(!!v)}
                  className="mt-0.5"
                />
                <label htmlFor="agree" className="text-sm leading-relaxed cursor-pointer">
                  I agree to the Terms of Service and authorize monthly invoicing including applicable 6% O.B. (Omzetbelasting Curaçao). I confirm I am authorized to sign on behalf of <strong>{businessName}</strong>.
                </label>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button
                className="w-full h-11"
                onClick={handleSubmit}
                disabled={signAgreement.isPending}
              >
                {signAgreement.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Generating & saving signed agreement…
                  </>
                ) : (
                  "Sign Agreement & Access Dashboard"
                )}
              </Button>

              <p className="text-xs text-muted-foreground text-center">
                Your IP address and timestamp will be recorded for audit purposes. A signed PDF will be stored securely.
              </p>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h4 className="font-semibold text-foreground">{title}</h4>
      <div className="text-muted-foreground space-y-1.5">{children}</div>
    </div>
  );
}
