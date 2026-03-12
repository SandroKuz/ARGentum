export type CategoryId = 'doors' | 'furniture' | 'stairs' | 'exterior' | 'carpets' | 'other';

export interface Category {
  id: CategoryId;
  name: string;
  icon: string;
}

export const CATEGORIES: Category[] = [
  { id: 'doors', name: 'Двери', icon: 'Door' },
  { id: 'furniture', name: 'Мебель', icon: 'Sofa' },
  { id: 'stairs', name: 'Лестницы', icon: 'Stairs' },
  { id: 'exterior', name: 'Экстерьер', icon: 'Tree' },
  { id: 'carpets', name: 'Ковры', icon: 'Rug' },
];

export interface Product {
  id: number;
  name: string;
  description: string;
  model_url: string;
  thumbnail_url: string;
  price: number;
  category: CategoryId;
  variants_list?: string;
}

export interface User {
  email: string;
  role: string;
}
