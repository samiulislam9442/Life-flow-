import React from 'react';
import {
  BookMarked,
  BookOpen,
  Code2,
  Coffee,
  Dumbbell,
  Layers,
  Moon,
  MoreHorizontal,
  Share2,
  Smartphone,
  Tag,
  User,
  Users,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  BookOpen,
  Code2,
  Layers,
  Smartphone,
  Share2,
  Users,
  User,
  Coffee,
  Moon,
  Dumbbell,
  BookMarked,
  MoreHorizontal,
  Tag,
};

export const CATEGORY_ICON_OPTIONS = Object.keys(ICON_MAP);

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = ICON_MAP[name] || Tag;
  return <Icon className={className} style={style} />;
}
