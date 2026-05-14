import { Link } from "react-router-dom";
import { Car, Users, Fuel, Settings2, Briefcase } from "lucide-react";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCurrency } from "@/hooks/use-currency";
import { toLocalDateString } from "@/lib/date-time-utils";

interface CarModelCardProps {
  carModel: {
    id: string;
    brand: string;
    model: string;
    category: string | null;
    daily_rate: number;
    image_url: string | null;
    seats: number | null;
    luggage_capacity?: number | null;
    transmission: string | null;
    fuel_type: string | null;
    features: string[] | null;
  };
  pickupDate?: Date;
  returnDate?: Date;
  locationId?: string;
}

export function CarModelCard({ carModel, pickupDate, returnDate, locationId }: CarModelCardProps) {
  const { format } = useCurrency();

  // Build URL with date params if provided
  const buildDetailsUrl = () => {
    const baseUrl = `/vehicles/${carModel.id}`;
    const params = new URLSearchParams();
    
    if (pickupDate) params.set("pickup", toLocalDateString(pickupDate));
    if (returnDate) params.set("return", toLocalDateString(returnDate));
    if (locationId) params.set("location", locationId);
    
    const queryString = params.toString();
    return queryString ? `${baseUrl}?${queryString}` : baseUrl;
  };

  return (
    <Card className="overflow-hidden hover:shadow-lg transition-shadow">
      {/* Image */}
      <div className="aspect-[16/10] bg-muted relative overflow-hidden">
        {carModel.image_url ? (
          <img
            src={carModel.image_url}
            alt={`${carModel.brand} ${carModel.model}`}
            className="object-cover w-full h-full"
          />
        ) : (
          <div className="flex items-center justify-center h-full">
            <Car className="h-16 w-16 text-muted-foreground/50" />
          </div>
        )}
        {carModel.category && (
          <Badge className="absolute top-3 left-3" variant="secondary">
            {carModel.category}
          </Badge>
        )}
      </div>

      <CardContent className="p-4">
        {/* Title */}
        <h3 className="font-semibold text-lg">
          {carModel.brand} {carModel.model}
        </h3>

        {/* Features */}
        <div className="flex flex-wrap gap-3 mt-3 text-sm text-muted-foreground">
          {carModel.seats && (
            <div className="flex items-center gap-1">
              <Users className="h-4 w-4" />
              <span>{carModel.seats} seats</span>
            </div>
          )}
          {carModel.transmission && (
            <div className="flex items-center gap-1">
              <Settings2 className="h-4 w-4" />
              <span className="capitalize">{carModel.transmission}</span>
            </div>
          )}
          {carModel.fuel_type && (
            <div className="flex items-center gap-1">
              <Fuel className="h-4 w-4" />
              <span className="capitalize">{carModel.fuel_type}</span>
            </div>
          )}
          {carModel.luggage_capacity != null && carModel.luggage_capacity > 0 && (
            <div className="flex items-center gap-1">
              <Briefcase className="h-4 w-4" />
              <span>{carModel.luggage_capacity} bags</span>
            </div>
          )}
        </div>
      </CardContent>

      <CardFooter className="p-4 pt-0 flex items-center justify-between">
        <div>
          <span className="text-2xl font-bold">
            {format(carModel.daily_rate)}
          </span>
          <span className="text-sm text-muted-foreground">/day</span>
        </div>
        <Button 
          asChild
          className="hover:opacity-90"
          style={{ 
            backgroundColor: `hsl(var(--dynamic-accent, var(--primary)))`,
            color: `hsl(var(--dynamic-accent-foreground, var(--primary-foreground)))`
          }}
        >
          <Link to={buildDetailsUrl()}>Select</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
