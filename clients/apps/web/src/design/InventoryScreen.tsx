import { BentoGrid, buttonClass, GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { ProjectArt } from './ProjectArt';
import { AREAS, PROJECTS, type Project } from './sample';
import { useMoney, useTr } from './useTr';

type Filter = 'all' | 'vip' | Project['area'];

export function InventoryScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const money = useMoney();
  const [filter, setFilter] = useState<Filter>('all');

  const shown = PROJECTS.filter(
    (project) => filter === 'all' || (filter === 'vip' ? project.vip : project.area === filter),
  );
  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: tr('All areas', 'كل المناطق') },
    ...Object.entries(AREAS).map(([value, name]) => ({ value: value as Filter, label: name[locale] })),
    { value: 'vip', label: tr('48h VIP early access', 'إتاحة مبكرة لـVIP') },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label={tr('Filter projects', 'تصفية المشروعات')} className="flex flex-wrap gap-2">
        {filters.map(({ value, label }) => (
          <GlassButton
            key={value}
            size="sm"
            variant={filter === value ? 'primary' : 'glass'}
            aria-pressed={filter === value}
            className={value === 'vip' && filter !== 'vip' ? 'bg-vip-gold-bg text-vip-gold-ink' : undefined}
            onClick={() => setFilter(value)}
          >
            {label}
          </GlassButton>
        ))}
      </div>
      <p role="status" className="text-sm text-ink-soft">{tr(`${shown.length} projects`, `${shown.length} مشروعات`)}</p>
      <BentoGrid key={filter} className="sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((project) => (
          <GlassCard key={project.id} interactive className="flex flex-col p-4">
            <ProjectArt gold={project.vip} className="h-40" />
            <div className="mt-4 flex items-start justify-between gap-3 px-1">
              <div>
                <h2 className="text-lg font-bold">{project.name[locale]}</h2>
                <p className="text-sm text-ink-soft">
                  {project.developer[locale]} · {AREAS[project.area][locale]}
                </p>
              </div>
              {project.vip && <StatusPill tone="gold">{tr('VIP 48h', 'VIP مبكر')}</StatusPill>}
            </div>
            <p className="mt-3 px-1 text-sm">
              {tr('From', 'من')} <strong>{money(project.price)}</strong> · {tr(`${project.units} units`, `${project.units} وحدة`)}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Link to="/design/brokerage/project" aria-label={`${tr('Ask AI Agent', 'اسأل المساعد')}: ${project.name[locale]}`} className={buttonClass()}>
                {tr('Ask AI Agent', 'اسأل المساعد')}
              </Link>
              <Link to="/design/brokerage/project" aria-label={`${tr('View Units', 'عرض الوحدات')}: ${project.name[locale]}`} className={buttonClass({ variant: 'glass' })}>
                {tr('View Units', 'عرض الوحدات')}
              </Link>
            </div>
          </GlassCard>
        ))}
      </BentoGrid>
    </div>
  );
}
