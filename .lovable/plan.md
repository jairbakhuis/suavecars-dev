

## Plan: Sync Dutch (and English) Translation Files

### Problem
Many translation keys added in recent features only exist as inline fallbacks in code (e.g., `t("settings.licenseRequired", "Require driver's license")`). They are missing from both `en.json` and `nl.json`. The Dutch file structurally matches the English file for older keys but all newer keys are absent from both files.

### Missing keys to add (to both en.json and nl.json)

**`booking.customerForm`** section — add:
- `dateOfBirth`, `licenseNumber`, `licenseExpiry`, `licenseNumberRequired`, `licenseExpiryRequired`
- `country`, `selectCountry`, `searchCountry`, `noCountryFound`
- `biller`, `separateBiller`, `sameAsDriver`, `billerName`, `billerNamePlaceholder`, `billerEmail`, `billerAddress`, `billerAddressPlaceholder`

**`settings`** section — add:
- `rentalRequirements`, `rentalRequirementsDescription`, `minimumDriverAge`, `minimumAgeInvalid`, `minimumAgePlaceholder`, `minimumAgeHelper`
- `licenseRequired`, `licenseRequiredHelper`
- `selfPickup`, `selfPickupHint`, `selfPickupAddresses`
- `paymentMethods`, `paymentMethodsDesc`, `stripeConnect` (and related Stripe keys from PaymentSettingsTab)
- `googleReviewLink`, `googleReviewLinkDescription`, `googleReviewUrl`, `googleReviewLinkHint`
- `minReservationDays`, `minReservationDaysLabel`, `minReservationDaysHint`
- `payments`, `communication`
- `websiteLanguage`, `websiteLanguageDescription`

**`dashboard`** section — add:
- `noCostsRecorded`

**`public`** section — add:
- `heroEyebrow`, `reviewTitle`, `reviewDescription`, `leaveReview`
- `confirmation.paymentSuccessful`, `confirmation.returnLocation`
- `checkout.pickupTimeInPast`, `checkout.minimumRentalDuration`, `checkout.minimumDaysRequired`, `checkout.locationDetailsRequired`

### Approach
1. Do a thorough sweep of all `t("key", "fallback")` calls across the codebase to extract every key+fallback pair
2. Add all missing keys to `en.json` with the English fallback text
3. Add all missing keys to `nl.json` with proper Dutch translations
4. Both files will be fully updated in a single pass

### Files to modify
1. `src/i18n/locales/en.json`
2. `src/i18n/locales/nl.json`

