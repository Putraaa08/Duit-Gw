import {
  ArrowLeftRight,
  Bike,
  Coffee,
  Gamepad2,
  GraduationCap,
  Heart,
  HeartPulse,
  Package,
  Receipt,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
} from 'lucide-react';

interface CategoryIconProps {
  name?: string;
  className?: string;
}

export function CategoryIcon({ name, className = 'w-4 h-4' }: CategoryIconProps) {
  switch (name) {
    case 'Utensils':
      return <Utensils className={className} />;
    case 'Coffee':
      return <Coffee className={className} />;
    case 'Gamepad2':
      return <Gamepad2 className={className} />;
    case 'Receipt':
      return <Receipt className={className} />;
    case 'Bike':
      return <Bike className={className} />;
    case 'ShoppingBag':
      return <ShoppingBag className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Package':
      return <Package className={className} />;
    case 'Heart':
      return <Heart className={className} />;
    case 'HeartPulse':
      return <HeartPulse className={className} />;
    case 'TrendingUp':
      return <TrendingUp className={className} />;
    case 'Wallet':
      return <Wallet className={className} />;
    case 'ArrowLeftRight':
      return <ArrowLeftRight className={className} />;
    case 'SlidersHorizontal':
      return <SlidersHorizontal className={className} />;
    default:
      return <Tag className={className} />;
  }
}
