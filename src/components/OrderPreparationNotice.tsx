import { useEffect, useState } from "react";
import { orderPreparationNotice } from "@/lib/order-preparation";

export function OrderPreparationNotice({ className = "", orderedAt }: { className?: string; orderedAt?: string }) {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { setNotice(orderPreparationNotice(orderedAt ? new Date(orderedAt) : new Date())); }, [orderedAt]);
  if (!notice) return null;
  return <p role="note" className={`rounded-md border border-border bg-secondary p-3 text-sm ${className}`}>{notice}</p>;
}
