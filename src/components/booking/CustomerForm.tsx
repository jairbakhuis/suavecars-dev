import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { format } from "date-fns";
import { CalendarIcon, Upload, X, Check, ChevronsUpDown } from "lucide-react";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { countries } from "@/lib/countries";
import { validateMinimumAge } from "@/lib/age-utils";

function createCustomerSchema(minimumAge: number | null, licenseRequired: boolean = true) {
  return z.object({
    firstName: z.string().min(2, "booking.customerForm.firstNameMin"),
    lastName: z.string().min(2, "booking.customerForm.lastNameMin"),
    email: z.string().email("booking.customerForm.invalidEmail"),
    phone: z.string().min(10, "booking.customerForm.invalidPhone"),
    address: z.string().optional(),
    city: z.string().optional(),
    country: z.string().optional(),
    notes: z.string().optional(),
    communicationPreference: z.enum(["email", "whatsapp", "both"]).default("email"),
    driverLicenseNumber: licenseRequired
      ? z.string().min(1, "booking.customerForm.licenseNumberRequired")
      : z.string().optional(),
    driverLicenseExpiry: licenseRequired
      ? z.date({ required_error: "booking.customerForm.licenseExpiryRequired" })
      : z.date().optional().nullable(),
    dateOfBirth: z.date({ required_error: "Date of birth is required" }),
  }).refine((data) => {
    if (minimumAge && minimumAge > 0 && data.dateOfBirth) {
      const error = validateMinimumAge(data.dateOfBirth, minimumAge);
      return !error;
    }
    return true;
  }, {
    message: minimumAge ? `You must be at least ${minimumAge} years old to rent a vehicle.` : "",
    path: ["dateOfBirth"],
  });
}

export type CustomerFormData = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address?: string;
  city?: string;
  country?: string;
  notes?: string;
  communicationPreference: "email" | "whatsapp" | "both";
  driverLicenseNumber: string;
  driverLicenseExpiry: Date;
  dateOfBirth?: Date | null;
  driverLicenseImage?: File | null;
};

interface CustomerFormProps {
  onSubmit: (data: CustomerFormData) => void;
  defaultValues?: Partial<CustomerFormData>;
  children?: React.ReactNode;
  minimumAge?: number | null;
  licenseRequired?: boolean;
}

export function CustomerForm({ onSubmit, defaultValues, children, minimumAge = null, licenseRequired = true }: CustomerFormProps) {
  const { t } = useTranslation();
  const [licenseImage, setLicenseImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [countryOpen, setCountryOpen] = useState(false);

  const schema = createCustomerSchema(minimumAge ?? null, licenseRequired);
  type FormValues = z.infer<typeof schema>;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      country: "",
      notes: "",
      communicationPreference: "email",
      driverLicenseNumber: "",
      driverLicenseExpiry: undefined,
      dateOfBirth: undefined,
      ...defaultValues,
    },
  });

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        return;
      }
      setLicenseImage(file);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setLicenseImage(null);
    setImagePreview(null);
  };

  const handleFormSubmit = (data: FormValues) => {
    onSubmit({
      ...data,
      dateOfBirth: data.dateOfBirth ?? null,
      driverLicenseImage: licenseImage,
    } as CustomerFormData);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleFormSubmit)} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="firstName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("booking.customerForm.firstName")} *</FormLabel>
                <FormControl>
                  <Input placeholder="John" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="lastName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("booking.customerForm.lastName")} *</FormLabel>
                <FormControl>
                  <Input placeholder="Doe" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("booking.customerForm.email")} *</FormLabel>
                <FormControl>
                  <Input type="email" placeholder="john@example.com" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="country"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>{t("booking.customerForm.country", "Country")}</FormLabel>
                <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={countryOpen}
                        className={cn(
                          "w-full justify-between font-normal",
                          !field.value && "text-muted-foreground"
                        )}
                      >
                        {field.value || t("booking.customerForm.selectCountry", "Select country")}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0 z-50 bg-popover" align="start">
                    <Command>
                      <CommandInput placeholder={t("booking.customerForm.searchCountry", "Search country...")} />
                      <CommandList>
                        <CommandEmpty>{t("booking.customerForm.noCountryFound", "No country found.")}</CommandEmpty>
                        <CommandGroup>
                          {countries.map((country) => (
                            <CommandItem
                              key={country}
                              value={country}
                              onSelect={() => {
                                field.onChange(country);
                                setCountryOpen(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  field.value === country ? "opacity-100" : "opacity-0"
                                )}
                              />
                              {country}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("booking.customerForm.phone")} *</FormLabel>
                <FormControl>
                  <PhoneInput
                    value={field.value}
                    onChange={field.onChange}
                    selectedCountry={form.watch("country")}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="city"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("booking.customerForm.city")}</FormLabel>
                <FormControl>
                  <Input placeholder="Amsterdam" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="address"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("booking.customerForm.address")}</FormLabel>
              <FormControl>
                <Input placeholder="Street address" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Date of Birth */}
        <div className="border rounded-lg p-4 space-y-4">
          <h3 className="font-medium text-sm">{t("booking.customerForm.personalInfo", "Personal Information")}</h3>
          <FormField
            control={form.control}
            name="dateOfBirth"
            render={({ field }) => {
              const inlineAgeError = field.value ? validateMinimumAge(field.value, minimumAge) : null;
              return (
                <FormItem className="flex flex-col">
                  <FormLabel>
                    {t("booking.customerForm.dateOfBirth", "Date of Birth")} *
                  </FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full md:w-[280px] pl-3 text-left font-normal",
                            !field.value && "text-muted-foreground",
                            inlineAgeError && "border-destructive"
                          )}
                        >
                          {field.value ? (
                            format(field.value, "PPP")
                          ) : (
                            <span>{t("booking.customerForm.pickDateOfBirth", "Select your date of birth")}</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value ?? undefined}
                        onSelect={field.onChange}
                        disabled={(date) => date > new Date() || date < new Date("1900-01-01")}
                        initialFocus
                        defaultMonth={field.value ?? new Date(new Date().getFullYear() - 25, 0, 1)}
                        className={cn("p-3 pointer-events-auto")}
                        captionLayout="dropdown-buttons"
                        fromYear={1930}
                        toYear={new Date().getFullYear()}
                      />
                    </PopoverContent>
                  </Popover>
                  {inlineAgeError && (
                    <p className="text-sm font-medium text-destructive">{inlineAgeError}</p>
                  )}
                  <FormMessage />
                </FormItem>
              );
            }}
          />
        </div>

        {/* Driver License Section */}
        <div className="border rounded-lg p-4 space-y-4">
          <h3 className="font-medium text-sm">{t("booking.customerForm.driverLicense", "Driver License")}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="driverLicenseNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("booking.customerForm.licenseNumber", "License Number")} {licenseRequired ? "*" : ""}</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. 1234567890" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="driverLicenseExpiry"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>{t("booking.customerForm.licenseExpiry", "Expiration Date")} {licenseRequired ? "*" : ""}</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full pl-3 text-left font-normal",
                            !field.value && "text-muted-foreground"
                          )}
                        >
                          {field.value ? (
                            format(field.value, "PPP")
                          ) : (
                            <span>{t("booking.customerForm.pickDate", "Pick a date")}</span>
                          )}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value ?? undefined}
                        onSelect={field.onChange}
                        disabled={(date) => date < new Date()}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {/* License Image Upload */}
          <div>
            <FormLabel>{t("booking.customerForm.licenseImage", "License Photo")}</FormLabel>
            {imagePreview ? (
              <div className="relative mt-2 inline-block">
                <img
                  src={imagePreview}
                  alt="Driver license"
                  className="h-32 w-auto rounded-md border object-cover"
                />
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  className="absolute -top-2 -right-2 h-6 w-6"
                  onClick={removeImage}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <label className="mt-2 flex cursor-pointer items-center gap-2 rounded-md border border-dashed p-4 text-sm text-muted-foreground hover:border-primary transition-colors">
                <Upload className="h-4 w-4" />
                <span>{t("booking.customerForm.uploadLicense", "Upload a photo of your driver license")}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageChange}
                />
              </label>
            )}
          </div>
        </div>

        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("booking.customerForm.specialRequests")}</FormLabel>
              <FormControl>
                <Textarea
                  placeholder={t("booking.customerForm.specialRequestsPlaceholder")}
                  className="resize-none"
                  rows={3}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {children}
      </form>
    </Form>
  );
}
