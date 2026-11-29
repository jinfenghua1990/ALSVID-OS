export type SavedShippingAddress = {
  id: string;
  recipientName: string;
  phone: string;
  countryCode: string;
  postalCode: string;
  region: string;
  city: string;
  addressLine1: string;
  addressLine2: string;
  addressType: 'shipping' | 'billing' | 'both';
  isDefault: boolean;
};

export function defaultShippingAddress(addresses: SavedShippingAddress[]): SavedShippingAddress | null;
export function deliveryFromSavedAddress(address: SavedShippingAddress): {
  name: string;
  phone: string;
  country: string;
  city: string;
  postalCode: string;
  address: string;
};
