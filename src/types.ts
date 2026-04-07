export interface Product {
  id: number;
  name: string;
  description: string;
  model_url: string;
  thumbnail_url: string | null;
  price: number;
  category: "entrance" | "interior";
  manufacturer_id: number;
  manufacturer_name?: string;
  manufacturer_slug?: string;
  seller_id: number;
  width_mm: number;
  height_mm: number;
  depth_mm: number;
}

export interface Manufacturer {
  id: number;
  name: string;
  slug: string;
  logo_url: string | null;
}

export interface User {
  id: number;
  email: string;
  role: "user" | "seller" | "admin";
  plan: "free" | "pro";
  plan_ends_at: string | null;
  ar_credits: number;
}

export interface Quota {
  plan: "free" | "pro";
  used: number;
  limit: number | null;
  remaining: number | null;
  ar_credits?: number;
}

export interface Discount {
  percent: number;
  seller_email: string;
}

export type DoorCategory = "entrance" | "interior";
