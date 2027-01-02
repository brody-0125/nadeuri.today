'use client';

import Link from 'next/link';
import { useTranslations, useLocale } from 'next-intl';
import { StationMeta, StationStatus, FacilityType } from '@/types';
import { useStationName } from '@/lib/station-i18n';
import { getStationSubtitle } from '@/lib/station-display';

interface StationCardProps {
  station: StationMeta;
  status?: StationStatus;
  compact?: boolean;
}

const LINE_COLORS: Record<string, string> = {
  '1': 'bg-line-1',
  '2': 'bg-line-2',
  '3': 'bg-line-3',
  '4': 'bg-line-4',
  '5': 'bg-line-5',
  '6': 'bg-line-6',
  '7': 'bg-line-7',
  '8': 'bg-line-8',
  '9': 'bg-line-9',
};

const FACILITY_TYPES: FacilityType[] = [
  'elevator',
  'escalator',
  'moving_walk',
  'wheelchair_lift',
  'safety_board',
];

const STATUS_STYLES = {
  fault: {
    pill: 'border-status-fault-border bg-status-fault-bg text-status-fault',
    dot: 'animate-pulse bg-status-fault',
  },
  maintenance: {
    pill: 'border-status-maintenance-border bg-status-maintenance-bg text-status-maintenance',
    dot: 'bg-status-maintenance',
  },
  operating: {
    pill: 'border-status-operating-border bg-status-operating-bg text-status-operating',
    dot: 'bg-status-operating',
  },
  unknown: {
    pill: 'border-status-unknown-border bg-status-unknown-bg text-status-unknown',
    dot: 'bg-status-unknown',
  },
};

export default function StationCard({ station, status, compact = false }: StationCardProps) {
  const t = useTranslations('stationCard');
  const tHome = useTranslations('home');
  const tStation = useTranslations('station');
  const locale = useLocale();
  const displayName = useStationName(station);
  const subtitle = getStationSubtitle(station, locale);

  const facilities = FACILITY_TYPES.flatMap((type) => status?.facilities[type] ?? []);
  const faultCount = facilities.filter((facility) => facility.status === 'FAULT').length;
  const maintCount = facilities.filter((facility) => facility.status === 'MAINTENANCE').length;
  const allOperating = facilities.length > 0 && facilities.every((facility) => facility.status === 'OPERATING');
  const statusKind = faultCount > 0 ? 'fault' : maintCount > 0 ? 'maintenance' : allOperating ? 'operating' : 'unknown';
  const statusLabel = statusKind === 'fault' ? t('faultCount', { count: faultCount })
    : statusKind === 'maintenance' ? t('maintCount', { count: maintCount })
    : statusKind === 'operating' ? t('allOperating') : t('noInfo');
  const { pill, dot } = STATUS_STYLES[statusKind];

  return (
    <Link
      href={`/${locale}/station/${station.code}/`}
      className="block group"
    >
      <article
        aria-label={`${displayName} ${station.lines.map(l => tHome('lineN', { line: l })).join('·')}, ${statusLabel}`}
        className={`flex items-center justify-between rounded-lg border border-border bg-surface transition-all hover:border-border-strong hover:shadow-paper ${
          compact ? 'gap-3 px-4 py-3' : 'flex-col gap-4 p-5 sm:flex-row sm:items-center'
        } ${
          faultCount > 0 ? 'border-l-[4px] border-l-status-fault-border' : maintCount > 0 ? 'border-l-[4px] border-l-status-maintenance-border' : ''
        }`}
      >
        <div className={`flex items-center ${compact ? 'gap-3' : 'items-start gap-4'}`}>
          {/* Line Badge */}
          <div className="flex-shrink-0">
            <div
              className={`flex items-center justify-center rounded-full font-mono font-bold text-white shadow-sm ${
                compact ? 'h-7 w-7 text-xs' : 'h-10 w-10 text-sm mt-1'
              } ${LINE_COLORS[station.lines[0]] ?? 'bg-status-unknown'}`}
              aria-label={tHome('lineN', { line: station.lines[0] })}
            >
              {station.lines[0]}
            </div>
          </div>
          {/* Info */}
          <div>
            <h3 className={`font-serif font-bold text-text-primary transition-colors group-hover:text-status-operating ${
              compact ? 'text-[15px]' : 'text-xl'
            }`}>
              {displayName}
              {!compact && subtitle && (
                <span className="block text-sm font-normal text-text-secondary" lang="ko">
                  {subtitle}
                </span>
              )}
            </h3>
            {!compact && (
              <div className="flex items-center gap-2 mt-1.5">
                {station.lines.map((line) => (
                  <span
                    key={line}
                    className="inline-flex items-center rounded border border-border bg-bg px-2 py-0.5 text-xs font-medium text-text-secondary"
                  >
                    {tHome('lineN', { line })}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Status Pill + Actions */}
        <div className={`flex items-center gap-2 ${compact ? '' : 'flex-col items-start sm:items-end gap-2'}`}>
          <div className={`inline-flex items-center gap-1.5 rounded-full border ${pill} ${compact ? 'px-2.5 py-1' : 'px-3 py-1.5'}`}>
            <span aria-hidden="true" className={`${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'} rounded-full ${dot}`} />
            <span className={`font-mono font-medium ${compact ? 'text-xs' : 'text-sm'}`}>{statusLabel}</span>
          </div>

          {!compact && (
            <div className="flex gap-3 text-xs text-text-secondary">
              <span className="flex items-center gap-1 transition-colors group-hover:text-status-operating">
                {tStation('viewDetail')}
                <span className="material-symbols-outlined text-sm" aria-hidden="true">arrow_forward</span>
              </span>
            </div>
          )}
        </div>
      </article>
    </Link>
  );
}
