import { Persona } from '@/components/Persona';
import type { NavItem } from '@/components/nav';
import { Badge } from '@/components/ui';

/** Honest placeholder for modules planned in later phases — no fake controls. */
export default function ComingSoon({ item }: { item: NavItem }) {
  return (
    <div className="fade-in mx-auto flex max-w-xl flex-col items-center gap-4 py-12 text-center">
      <Persona size={120} />
      <Badge tone="pink">Coming in Phase {item.phase}</Badge>
      <h1 className="flex items-center gap-2 font-display text-3xl font-semibold text-plum-900 dark:text-plum-50"><item.icon className="h-7 w-7" />{item.label}</h1>
      <p className="text-plum-600 dark:text-plum-300">{item.blurb}</p>
      <p className="text-sm text-plum-500 dark:text-plum-400">
        This module is not available yet. It will be switched on once it is fully functional, so nothing here pretends to work before it does.
        The database and AI architecture are already designed to support it.
      </p>
    </div>
  );
}
