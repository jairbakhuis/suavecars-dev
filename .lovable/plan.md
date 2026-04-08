

# Add Attachments to Reservation Wizard (Step 1)

## Overview
Add a file attachment section to Step 1 of the admin reservation wizard. Files are uploaded to the existing `client-attachments` storage bucket and saved to the `client_attachments` table, linked to the selected client.

## Plan

### 1. Add pending attachments to wizard state (`types.ts`)
- Add a `pendingAttachments` field to `WizardState` — an array of `{ file: File; category: string }` objects
- These are held in memory during Step 1 and uploaded on wizard submission

### 2. Add attachment UI to `ReservationDetailsStep.tsx`
- After the "Notes" section (before Price Summary), add an "Attachments" collapsible/section
- Include a category selector (reuse the same categories: Driver License, ID Document, Contract, Insurance, Other) and a file input
- Show a list of queued files with name, category, and a remove button
- Only show this section when a client is selected (`state.client_id` is set)

### 3. Upload attachments on wizard submission (`ReservationWizard.tsx`)
- After the reservation is successfully created, loop through `state.pendingAttachments`
- Upload each file to `client-attachments` storage bucket under `{client_id}/{timestamp}-{filename}`
- Create a `client_attachments` record for each via the existing `useCreateClientAttachment` hook
- Non-blocking: if an attachment upload fails, show a warning toast but don't fail the reservation

### Files to modify
- `src/components/reservations/wizard/types.ts` — add `pendingAttachments` to state
- `src/components/reservations/wizard/ReservationDetailsStep.tsx` — add attachment UI
- `src/components/reservations/ReservationWizard.tsx` — upload attachments after submission

