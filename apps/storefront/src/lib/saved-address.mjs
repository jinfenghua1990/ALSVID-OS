export function defaultShippingAddress(addresses) {
  return addresses.find(address => address.isDefault && address.addressType !== 'billing') || null;
}

export function deliveryFromSavedAddress(address) {
  return {
    name: address.recipientName,
    phone: address.phone,
    country: address.countryCode,
    city: address.city,
    postalCode: address.postalCode,
    address: [address.addressLine1, address.addressLine2, address.region].filter(Boolean).join(', '),
  };
}
