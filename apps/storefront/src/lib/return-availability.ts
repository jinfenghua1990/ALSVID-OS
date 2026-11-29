type ReturnRequest = {
  status: string;
  items: { itemId: string; quantity: number; receivedQuantity: number }[];
};

export function claimedReturnQuantities(returns: ReturnRequest[]) {
  const claimed = new Map<string, number>();
  for (const request of returns) {
    if (request.status !== 'pending' && request.status !== 'approved') continue;
    const hasReceipt = request.status === 'approved'
      && request.items.some((item) => item.receivedQuantity > 0);
    for (const item of request.items) {
      const quantity = hasReceipt ? item.receivedQuantity : item.quantity;
      if (quantity > 0) claimed.set(item.itemId, (claimed.get(item.itemId) || 0) + quantity);
    }
  }
  return claimed;
}
