

# Self-Service Tenant Signup Flow

## Overview
Transform the current invite-only admin signup into a self-service tenant registration system. New customers will be able to sign up, create their rental company (tenant), and get started after email verification.

## Current Problem
- The signup form only collects email + password
- `signUp()` in `use-auth.ts` checks `authorized_admin_emails` and rejects anyone not pre-listed
- There is no way for a new customer to self-register a tenant

## What Changes

### 1. Redesign the Signup Form (Auth.tsx)
When the user clicks "Sign up", the form will collect:
- **Company Name** (used as tenant name)
- **Company Slug** (auto-generated from company name, editable -- used for the URL like `/my-company/`)
- **First Name** and **Last Name**
- **Email Address**
- **Password** and **Confirm Password**
- **Or Sign up with Google** (in which case company name + slug are collected in a follow-up step)

### 2. Create a Backend Function for Tenant Registration
A new edge function `register-tenant` will handle the signup securely:
- Validates inputs (company name, slug uniqueness, email format)
- Creates the user via Supabase Auth (with email confirmation required)
- Creates the tenant record
- Adds the user to `authorized_admin_emails` with role `admin`
- Creates a `tenant_membership` record with role `owner`
- Assigns the `admin` role in `user_roles`
- All done server-side to prevent manipulation

### 3. Update the Auth Hook (use-auth.ts)
- Remove the `authorized_admin_emails` check from the client-side `signUp` function
- The new `signUp` will call the `register-tenant` edge function instead of directly calling `supabase.auth.signUp`

### 4. Post-Signup Email Verification Flow
- After signup, user sees: "Check your email to verify your account"
- User clicks the confirmation link in the email
- After verification, user can sign in at `/admin/auth`
- `LoginRedirect` already handles routing authenticated users to their tenant's admin panel

### 5. Google OAuth Signup Handling
- When a user signs in with Google for the first time and has no tenant membership, show a "Complete Registration" step asking for Company Name
- Create tenant + membership on the fly via the same edge function

## Flow Diagram

```text
User clicks "Sign Up"
       |
       v
Fills: Company Name, Name, Email, Password
       |
       v
Calls register-tenant edge function
       |
       v
Edge function creates:
  - Auth user (email unconfirmed)
  - Tenant record
  - authorized_admin_emails entry
  - user_roles (admin)
  - tenant_membership (owner)
       |
       v
User sees "Check your email"
       |
       v
User clicks verification link
       |
       v
User signs in -> redirected to /:slug/admin
```

## Technical Details

### New Edge Function: `supabase/functions/register-tenant/index.ts`
- Accepts: `{ companyName, slug, firstName, lastName, email, password }`
- Uses service role key to create user via admin API
- Generates slug from company name (lowercase, hyphens, no special chars)
- Checks slug uniqueness against `tenants` table
- Creates all required records in a transaction-like sequence
- Does NOT auto-confirm the email -- user must verify

### Modified Files
1. **`src/pages/admin/Auth.tsx`** -- Add company name, first/last name fields to signup mode; add slug preview; call register-tenant function instead of `signUp`
2. **`src/hooks/use-auth.ts`** -- Remove the `authorized_admin_emails` check from `signUp` (keep `signIn` as-is)
3. **`src/pages/platform/LoginRedirect.tsx`** -- Add handling for Google OAuth users with no tenant (show company name form)

### New Files
1. **`supabase/functions/register-tenant/index.ts`** -- Server-side tenant + user creation

### Config Changes
- Add `[functions.register-tenant]` with `verify_jwt = false` to config.toml (public endpoint, no auth needed since it creates the user)

### Slug Generation Logic
- Auto-generated from company name: `"My Rental Co"` -> `my-rental-co`
- Only lowercase letters, numbers, hyphens allowed
- Checked for uniqueness before creation
- User can edit before submitting

### Security Considerations
- Rate limiting in the edge function (max 5 registrations per IP per hour)
- Input validation and sanitization server-side
- Email must be verified before login works
- Slug validated against reserved words (admin, api, platform, etc.)
